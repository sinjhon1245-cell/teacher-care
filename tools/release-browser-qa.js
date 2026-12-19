// Full in-browser responsive regression. Requires Playwright in test runner.
'use strict';
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const SCREEN_DIR = process.env.QA_SCREEN_DIR || path.join(os.tmpdir(), 'teacher-care-release-qa');
const MIME = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2',
  '.ico':'image/x-icon','.pdf':'application/pdf'};
const server = http.createServer((req,res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url,'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  const full = path.resolve(ROOT, '.' + (p === '/' ? '/index.html' : p));
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
    res.writeHead(404).end('not found'); return;
  }
  res.writeHead(200,{'content-type': MIME[path.extname(full)] || 'application/octet-stream'});
  fs.createReadStream(full).pipe(res);
});
const listen = () => new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
(async () => {
  fs.mkdirSync(SCREEN_DIR,{recursive:true});
  await listen();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({headless:true,args:['--no-sandbox']});
  const page = await browser.newPage({viewport:{width:375,height:850}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(base,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(() => typeof App !== 'undefined' && REGION_ORDER.length === 16);
    const content=await page.evaluate(() => {
      const item = SITUS.find(x => x.id === 'refusal-to-leave-occupation');
      return {regionCount:REGION_ORDER.length,programs:Object.values(REGIONS).reduce((n,r)=>n+r.programs.length,0),
        existingPrograms:REGION_ORDER.filter(id=>!['gyeongbuk','sejong','chungnam','jeonnamgwangju'].includes(id)).reduce((n,id)=>n+REGIONS[id].programs.length,0),
        before13:REGION_ORDER.filter(id=>!['sejong','chungnam','jeonnamgwangju'].includes(id)).reduce((n,id)=>n+REGIONS[id].programs.length,0),
        before14:REGION_ORDER.filter(id=>!['chungnam','jeonnamgwangju'].includes(id)).reduce((n,id)=>n+REGIONS[id].programs.length,0),
        agencyOnly:REGION_ORDER.filter(id=>!REGIONS[id].offices.length),
        publicLatest:UpdateUI.latest().id,expectedPublicLatest:UPDATES.filter(u=>u.visibility!=='internal' && u.type!=='기능 개선')[0].id,hasPrevious:UpdateUI.list().some(u=>u.id==='2026-11-21-law-and-incheon-review'),hasWeeklyReview:UpdateUI.reviews().some(r=>r.checkedAt==='2026-11-28'),situation:item.legalCaution};
    });
    assert.equal(content.regionCount,16);
    assert.equal(content.existingPrograms,161,'기존 12개 지역의 지원 프로그램 161개가 그대로여야 해요');
    assert.equal(content.before13,174,'경북까지 13개 지역의 지원 프로그램 174개가 그대로여야 해요');
    assert.equal(content.before14,180,'세종까지 14개 지역 지원 프로그램 180개가 그대로여야 해요');
    assert.deepEqual(content.agencyOnly,['sejong'],'교육지원청이 없는 지역은 세종 하나예요');
    assert.equal(content.programs,192);
    assert.equal(content.publicLatest,content.expectedPublicLatest,'actual public latest must match the newest published update');
    assert.ok(content.hasPrevious && content.hasWeeklyReview,'Nov 21 actual changes and Nov 28 weekly review both preserved');
    // 실제 모달 DOM에서도 최신순/접힘/후속 날짜를 확인합니다.
    await page.evaluate(() => { UpdateUI.open(''); });
    const hist = await page.locator('#update-dialog .update-item').evaluateAll(items=>items.map(el=>({date:el.dataset.historyDate,kind:el.dataset.historyKind})));
    assert.ok(hist.length>2 && hist.every((x,i)=>!i||hist[i-1].date>=x.date),'dialog history chronological');
    assert.ok(hist.findIndex(x=>x.date==='2026-12-02'&&x.kind==='update') < hist.findIndex(x=>x.date==='2026-11-28'&&x.kind==='review'));
    assert.ok(!(await page.locator('#update-dialog .update-review-details').first().evaluate(el=>el.open)),'review details collapsed');
    await page.locator('#update-dialog .update-review-details > summary').first().click();
    assert.ok(await page.locator('#update-dialog .update-review-details').first().evaluate(el=>el.open));
    await page.evaluate(() => UpdateUI.close());
    assert.ok(content.situation.includes('긴급'));
    await page.evaluate(() => {App.setRegion('incheon');App.setState({onboarding:false});App.nav('home');});
    const source=fs.readFileSync(path.join(ROOT,'tools/ui-check.js'),'utf8');
    let combos=0;
    for (const width of [360,375,390,430,768,769,881,920,921,961,1024,1280,1440]) {
      await page.setViewportSize({width,height:900});
      const result = await page.evaluate(async code => await eval(code), source);
      combos+=result.조합;
      console.log('UI '+width+': '+result.조합+' combinations; errors='+result.실패);
      if (result.실패) console.log(JSON.stringify(result.fails.slice(0,14)));
      assert.equal(result.조합,80,'Unexpected region/menu combinations for '+width);
      assert.equal(result.실패,0,'UI regression at '+width+'px');
    }
    assert.equal(combos,1040,'13 widths × 16 regions × 5 menus');
    // 100% 글자 헤더: 13개 너비 × 16개 지역 × 5개 메뉴에서 한 줄이라 .is-wrapped가 붙지 않고(기존 모양 그대로), PC 메뉴도 한 줄이에요
    let header100=0;
    for (const width of [360,375,390,430,768,769,881,920,921,961,1024,1280,1440]) {
      await page.setViewportSize({width,height:900});
      const r=await page.evaluate(() => {
        const bad=[];let n=0;document.documentElement.style.fontSize='';
        for (const id of REGION_ORDER) for (const [pg] of PAGES) {
          App.setRegion(id);App.nav(pg);n++;
          if (document.querySelector('.site-header').classList.contains('is-wrapped')) bad.push(id+'/'+pg+' is-wrapped');
          const nav=document.querySelector('.main-nav');
          if (getComputedStyle(nav).display!=='none') {
            const rows=new Set([...nav.children].map(b=>Math.round(b.getBoundingClientRect().top))).size;
            if (rows!==1) bad.push(id+'/'+pg+' 메뉴 '+rows+'줄');
          }
        }
        App.setRegion('incheon');App.nav('home');
        return {n,bad};
      });
      header100+=r.n;
      assert.equal(r.bad.length,0,'100% header must stay on one line at '+width+'px: '+JSON.stringify(r.bad.slice(0,5)));
    }
    assert.equal(header100,1040);
    for (const width of [375,768,1440]) {
      await page.setViewportSize({width,height:900});
      await page.evaluate(() => {App.setRegion('incheon');App.setState({onboarding:false});App.nav('home');window.scrollTo(0,0)});
      await page.screenshot({path:path.join(SCREEN_DIR,'home-'+width+'.png'),fullPage:true});
      for (const screen of ['home','guide','care','support']) {
        const result=await page.evaluate(pg => {
          App.nav(pg);
          document.documentElement.style.fontSize='32px';
          App.render();
          return {overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
            page:pg,main:!!document.querySelector('main')};
        },screen);
        if (result.overflow>1) console.log('200% text overflow',width,result);
        assert.ok(result.main);
        assert.ok(result.overflow<=1,'200% text horizontal overflow at '+width+' '+screen+': '+result.overflow+'px');
      }
      await page.evaluate(() => {document.documentElement.style.fontSize='';App.nav('home')});
    }
    // 위 200% 검사의 문서 너비(scrollWidth)는 html·body의 overflow-x: clip 때문에 넘쳐도 0px이에요. 그래서 아래에서 실제 요소를 하나씩 재요.
    // 먼저 그 요소 검사(ui-check.js의 tcOffscreenElements)가 화면보다 넓은 요소를 정말 잡는지 확인해요
    const probe=await page.evaluate(() => {
      const d=document.createElement('div');d.className='qa-wide-probe';d.style.cssText='width:3000px;height:4px';
      document.querySelector('main').appendChild(d);
      const r={doc:document.documentElement.scrollWidth-document.documentElement.clientWidth,found:window.tcOffscreenElements().some(x=>x.includes('qa-wide-probe'))};
      d.remove();return r;
    });
    assert.ok(probe.found,'element overflow check must catch an element wider than the screen (document width shows '+probe.doc+'px)');
    // 200% 글자 × 모바일 360·375·390·430, 태블릿 768·769·920·921, PC 1024·1280·1440 × 16개 지역 × 5개 메뉴:
    // 화면 밖 요소, 하단 메뉴 칸·글자, 하단 메뉴보다 넉넉한 본문 아래 여백, 고정 헤더 안 요소 겹침
    const WIDTHS_ALL=[360,375,390,430,768,769,920,921,1024,1280,1440];
    let text200=0;
    for (const width of WIDTHS_ALL) {
      await page.setViewportSize({width,height:width<769?812:900});
      const r=await page.evaluate(() => {
        const fails=[];let n=0;let headerH=0;
        document.documentElement.style.fontSize='32px';
        for (const id of REGION_ORDER) for (const [pg] of PAGES) {
          App.setRegion(id);App.nav(pg);window.scrollTo(0,0);n++;
          const tag=id+'/'+pg+' ';
          window.tcOffscreenElements().slice(0,3).forEach(o=>fails.push(tag+'화면 밖 요소 '+o));
          const vw=document.documentElement.clientWidth;
          const bn=document.querySelector('.bottom-nav');
          if (bn && getComputedStyle(bn).display!=='none') {
            bn.querySelectorAll('.bn-btn').forEach(b=>{
              const br=b.getBoundingClientRect();const label=b.innerText.replace(/\s+/g,' ').trim();
              if (br.left<-1||br.right>vw+1) fails.push(tag+'하단 메뉴 칸 '+label+' '+Math.round(br.left)+'~'+Math.round(br.right));
              [...b.children].forEach(c=>{const q=c.getBoundingClientRect();if(q.left<br.left-1||q.right>br.right+1)fails.push(tag+'하단 메뉴 글자 '+label);});
            });
            if (parseFloat(getComputedStyle(document.body).paddingBottom)<bn.getBoundingClientRect().height-1) fails.push(tag+'본문 아래 여백이 하단 메뉴보다 작아요');
          }
          const sh=document.querySelector('.site-header');
          if (!sh||getComputedStyle(sh).position!=='sticky') fails.push(tag+'헤더가 고정되지 않았어요');
          headerH=Math.max(headerH,sh?sh.getBoundingClientRect().height:0);
          const head=[...document.querySelectorAll('.header-inner > *')].filter(e=>{const q=e.getBoundingClientRect();return q.width&&q.height&&getComputedStyle(e).visibility!=='hidden';});
          for (let i=0;i<head.length;i++) for (let j=i+1;j<head.length;j++) {
            const a=head[i].getBoundingClientRect(),b=head[j].getBoundingClientRect();
            if (a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1) fails.push(tag+'헤더 겹침 '+head[i].className+' × '+head[j].className);
          }
          // PC·태블릿(메뉴가 헤더에 있을 때): 메뉴 5개가 모두 보이고 글자를 줄이지 않으며 한 줄로 놓여, 고정 헤더가 화면의 20% 이하만 가려요
          const nav=document.querySelector('.main-nav');
          if (sh&&nav&&getComputedStyle(nav).display!=='none') {
            const btns=[...nav.children];
            if (btns.length!==PAGES.length||btns.some(x=>{const q=x.getBoundingClientRect();return !q.width||q.left<-1||q.right>vw+1;})) fails.push(tag+'주요 메뉴가 숨겨지거나 화면 밖에 있어요');
            if (btns.some(x=>parseFloat(getComputedStyle(x).fontSize)<30)) fails.push(tag+'메뉴 글자가 작아졌어요');
            const rows=new Set(btns.map(x=>Math.round(x.getBoundingClientRect().top))).size;
            if (rows>1) fails.push(tag+'메뉴가 '+rows+'줄로 쌓였어요');
            const hh=sh.getBoundingClientRect().height;
            if (hh>innerHeight*0.2) fails.push(tag+'고정 헤더가 화면의 '+Math.round(hh/innerHeight*100)+'%('+Math.round(hh)+'px)를 가려요');
          }
        }
        document.documentElement.style.fontSize='';App.setRegion('incheon');App.nav('home');
        return {n,fails,headerH:Math.round(headerH)};
      });
      text200+=r.n;
      console.log('200% '+width+': '+r.n+' combinations; header max '+r.headerH+'px; errors='+r.fails.length);
      if (r.fails.length) console.log(JSON.stringify(r.fails.slice(0,12)));
      assert.equal(r.n,80);
      assert.equal(r.fails.length,0,'200% text layout at '+width+'px');
    }
    assert.equal(text200,880);
    // 다시 그리지 않아도 창 크기·확대가 바뀌면(resize) 헤더 접힘을 다시 재요: 100% → 200% → 100%
    await page.setViewportSize({width:1280,height:900});
    const refit=await page.evaluate(async () => {
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const wrapped=()=>document.querySelector('.site-header').classList.contains('is-wrapped');
      App.setRegion('incheon');App.nav('home');const a=wrapped();
      document.documentElement.style.fontSize='32px';window.dispatchEvent(new Event('resize'));await frame();const b=wrapped();
      document.documentElement.style.fontSize='';window.dispatchEvent(new Event('resize'));await frame();
      return {a,b,c:wrapped()};
    });
    assert.deepEqual(refit,{a:false,b:true,c:false},'header must re-fit on resize without a re-render');
    // 업데이트 창: 너비 8개 × 글자 100·200%. 창이 화면 안에 있고, 내용 중간까지 내려도 제목·닫기(×)가 창 위쪽에 보여요(고정 머리).
    // 창 안 요소도 화면 밖으로 나가지 않아요
    let dialogChecks=0;
    for (const width of [360,375,390,430,768,1024,1280,1440]) for (const size of ['','32px']) {
      await page.setViewportSize({width,height:width<769?812:900});
      const r=await page.evaluate(async size => {
        App.setRegion('incheon');App.nav('home');document.documentElement.style.fontSize=size;App.render();
        UpdateUI.open('');
        await new Promise(res=>setTimeout(res,60));
        const d=document.getElementById('update-dialog');const vw=document.documentElement.clientWidth,vh=innerHeight;
        const dr=d.getBoundingClientRect();
        d.scrollTop=Math.round((d.scrollHeight-d.clientHeight)/2);
        await new Promise(res=>setTimeout(res,30));
        const x=d.querySelector('.update-dialog-close').getBoundingClientRect(),t=d.querySelector('.update-dialog-title').getBoundingClientRect();
        const inside=q=>q.top>=dr.top-1&&q.bottom<=dr.bottom+1&&q.left>=dr.left-1&&q.right<=dr.right+1;
        const out={open:d.open,inView:dr.left>=-1&&dr.right<=vw+1&&dr.top>=-1&&dr.bottom<=vh+1,scrolled:d.scrollTop>0,close:inside(x),title:inside(t),off:window.tcOffscreenElements(d)};
        UpdateUI.close();document.documentElement.style.fontSize='';App.render();
        return out;
      },size);
      const tag='update dialog '+width+'px '+(size?'200%':'100%');
      assert.ok(r.open&&r.inView,tag+' must open inside the screen');
      assert.ok(r.scrolled,tag+' should be long enough to scroll');
      assert.ok(r.close&&r.title,tag+' title and close button must stay visible while scrolling');
      assert.deepEqual(r.off,[],tag+' elements outside the screen');
      dialogChecks++;
    }
    // 업데이트 내역 누적: 가상 이력 10·30·50·100건 × 모바일 375·PC 1280(실제 공개 항목을 돌려 쓰고 날짜만 바꿈, 정보 변경 1 : 정기점검 2).
    // 통합 최신순·빠짐없음, 3개월보다 오래된 달만 접고(기본 접힘·건수 일치), 최신 정보 변경·정기점검은 펼쳐 두며, 접기는 2단계까지,
    // 창 길이는 화면 8개 이하, 내려도 제목·닫기가 보이고 화면 밖 요소가 없어요. 접힌 달은 키보드(Enter)로 열려요
    let historyChecks=0;
    for (const width of [375,1280]) for (const n of [10,30,50,100]) {
      await page.setViewportSize({width,height:width<769?812:900});
      const r=await page.evaluate(async n => {
        const ups=UPDATES.filter(u=>u.visibility!=='internal'&&u.type!=='기능 개선');const rv=WEEKLY_REVIEWS[0];
        const today=UpdateUI.today();const start=new Date(today+'T00:00:00Z');const U=[],R=[];
        for (let i=0;i<n;i++) {
          const d=new Date(start-i*7*864e5/1.5).toISOString().slice(0,10);
          if (i%3===1) U.push(Object.assign({},ups[i%ups.length],{id:d+'-qa-'+i,date:d,showBanner:false}));
          else R.push(Object.assign({},rv,{id:d+'-qa-'+i,checkedAt:d,followUpAt:undefined,followUpDetails:undefined}));
        }
        window.__qaKeep={list:UpdateUI.list,reviews:UpdateUI.reviews};
        UpdateUI.list=()=>U;UpdateUI.reviews=()=>R;
        App.setRegion('incheon');App.nav('home');UpdateUI.open('');
        await new Promise(res=>setTimeout(res,60));
        const d=document.getElementById('update-dialog');
        const items=[...d.querySelectorAll('.update-item')];
        const order=items.map(e=>e.dataset.historyKind+':'+e.dataset.historyDate).join();
        const expect=UpdateUI.history().map(h=>h.kind+':'+h.date).join();
        const [y,m,dd]=today.split('-').map(Number);
        const old=new Date(Date.UTC(y,m-1-3,dd)).toISOString().slice(0,10);
        const months=[...d.querySelectorAll('.update-month')];
        const monthBad=months.filter(mo=>{
          const its=[...mo.querySelectorAll('.update-item')];const u=its.filter(e=>e.dataset.historyKind==='update').length,rr=its.length-u;
          const label=mo.querySelector('summary').textContent;
          return mo.querySelector('details').open||!its.length||(u&&!label.includes('정보 변경 '+u+'건'))||(rr&&!label.includes('정기점검 '+rr+'건'))||its.some(e=>e.dataset.historyDate>=old);
        }).length;
        const firstU=d.querySelector('.update-item[data-history-kind="update"]'),firstR=d.querySelector('.update-item[data-history-kind="review"]');
        const depth=Math.max(0,...[...d.querySelectorAll('details')].map(x=>{let k=0;for(let e=x;e;e=e.parentElement)if(e.tagName==='DETAILS')k++;return k;}));
        d.scrollTop=Math.round((d.scrollHeight-d.clientHeight)/2);
        await new Promise(res=>setTimeout(res,30));
        const dr=d.getBoundingClientRect();const inside=q=>q.top>=dr.top-1&&q.bottom<=dr.bottom+1;
        return {rendered:items.length,orderOk:order===expect,months:months.length,monthBad,
          latestOpen:!!firstU&&!firstU.closest('.update-month')&&!!firstR&&!firstR.closest('.update-month'),
          nested:d.querySelectorAll('.update-month .update-month').length,depth,
          screens:Math.round(d.scrollHeight/d.clientHeight*10)/10,
          head:inside(d.querySelector('.update-dialog-close').getBoundingClientRect())&&inside(d.querySelector('.update-dialog-title').getBoundingClientRect()),
          off:window.tcOffscreenElements(d)};
      },n);
      const tag='update history '+n+' at '+width+'px';
      assert.equal(r.rendered,n,tag+' every record must stay in the dialog');
      assert.ok(r.orderOk,tag+' must keep the combined newest-first order');
      assert.equal(r.monthBad,0,tag+' folded months must be closed, older than 3 months, and show matching counts');
      assert.ok(r.latestOpen,tag+' latest change and latest review must not be folded');
      assert.ok(r.nested===0&&r.depth<=2,tag+' folding must stay at most two levels (month → review)');
      assert.ok(r.screens<=8,tag+' dialog length '+r.screens+' screens (limit 8)');
      assert.ok(r.head,tag+' title and close must stay visible while scrolling');
      assert.deepEqual(r.off,[],tag+' elements outside the screen');
      if (n>=30) {
        assert.ok(r.months>0,tag+' older months must be folded');
        const sum=page.locator('#update-dialog .update-month-details > summary').first();
        await sum.focus();await page.keyboard.press('Enter');
        assert.ok(await page.locator('#update-dialog .update-month-details').first().evaluate(el=>el.open),tag+' month opens with Enter');
      } else assert.equal(r.months,0,tag+' recent records are not folded');
      await page.evaluate(() => {UpdateUI.close();UpdateUI.list=window.__qaKeep.list;UpdateUI.reviews=window.__qaKeep.reviews;delete window.__qaKeep;});
      historyChecks++;
    }
    // ── 지원 카드 변경 안내·확인 수준별 지원 기준·확인 전 번호(docs/design-system.md ‘지원 카드 변경 안내·지원 기준’) ──
    // 16개 지역 × 375·1280 × 글자 100·200%: 새 필드가 있는 카드는 규칙대로, 없는 카드는 지금 모양 그대로(새 상자·글자 없음)
    let supportChecks=0,supportCards=0;
    for (const width of [375,1280]) for (const size of ['','32px']) {
      await page.setViewportSize({width,height:width<769?812:900});
      const r=await page.evaluate(size => {
        const fails=[];let cards=0,changed=0;
        const fmt=d=>{const [y,m,dd]=d.split('-').map(Number);return y+'. '+m+'. '+dd+'.';};
        const vw=document.documentElement.clientWidth;
        document.documentElement.style.fontSize=size;
        for (const id of REGION_ORDER) {
          App.setRegion(id);App.nav('support',{supportType:'all',related:null});
          const items=[...document.querySelectorAll('#support-results > .support-item')];
          const progs=REGIONS[id].programs;
          if (items.length!==progs.length) {fails.push(id+' cards '+items.length+'/'+progs.length);continue;}
          items.forEach((li,i) => {
            const p=progs[i];const tag=id+'/'+p.t;cards++;
            const kids=[...li.children];
            const note=li.querySelector('.support-change'),box=li.querySelector('.support-criteria'),unv=li.querySelector('.btn-unverified'),cst=li.querySelector('.contact-status');
            const line=(li.querySelector(':scope > p.muted.small:last-child')||{}).textContent||'';
            if (!p.change&&!p.criteria&&!p.contactStatus) {
              if (note||box||unv||cst) fails.push(tag+' 기존 카드에 새 표시가 생겼어요');
              if (/변경 확인|전체 자료 확인/.test(line)) fails.push(tag+' 기존 카드 날짜 줄이 바뀌었어요');
              if (p.amount&&!li.querySelector(':scope > p.support-amount')) fails.push(tag+' 기존 지원 범위 문장이 없어요');
              return;
            }
            changed++;
            if (p.change) {
              const at=kids.indexOf(note),head=kids.findIndex(k=>k.classList.contains('support-head'));
              const between=kids.slice(head+1,at).every(k=>k.classList.contains('support-period'));
              if (!note||at<0||!between) fails.push(tag+' 변경 안내는 제목·배지 바로 아래 한 곳(접힌 상자 밖)');
              else {
                const r=note.getBoundingClientRect();
                if (!r.height||note.closest('details')) fails.push(tag+' 변경 안내가 보이지 않아요');
                if (r.right>vw+1||r.left<-1) fails.push(tag+' 변경 안내가 화면 밖');
                const title=note.querySelector('.callout-title').textContent;
                if (title!==p.change.label+(p.change.effectiveAt?' · '+fmt(p.change.effectiveAt)+' 시행':'')) fails.push(tag+' 변경 안내 제목 '+title);
                if (li.querySelectorAll('.support-change').length!==1) fails.push(tag+' 변경 안내는 한 곳');
              }
              if (!line.startsWith(fmt(p.change.checkedAt)+' 변경 확인 · ')||!line.includes(' 전체 자료 확인')) fails.push(tag+' 날짜 줄 '+line);
            }
            if (p.criteria) {
              if (!box||li.querySelector(':scope > p.support-amount')) fails.push(tag+' 지원 기준은 지원 범위 문장 대신 한 곳');
              else {
                const labels=[...box.querySelectorAll('.support-amount-label')].map(x=>x.textContent);
                const want=[...new Set(p.criteria.map(x=>({current:'현재 지원 기준',prior:'기존 지원 기준',revision:'개정 안내(세부 조건 확인 필요)'})[x.basis]))];
                if (JSON.stringify(labels)!==JSON.stringify(want)) fails.push(tag+' 기준 이름 '+JSON.stringify(labels));
                box.querySelectorAll('.criteria-group').forEach(g => {
                  const cur=g.classList.contains('is-current');
                  g.querySelectorAll('dd').forEach(dd => {const w=+getComputedStyle(dd).fontWeight;if (cur?w<600:w>400) fails.push(tag+' 굵기 '+g.className+' '+w);});
                });
                if (box.querySelectorAll('dt').length!==p.criteria.length||box.querySelectorAll('dd').length!==p.criteria.length) fails.push(tag+' 행 수');
                const r=box.getBoundingClientRect();if (r.right>vw+1) fails.push(tag+' 지원 기준이 화면 밖');
              }
              const det=li.querySelector('.support-more');const dts=det?[...det.querySelectorAll('dt')].map(x=>x.textContent):[];
              if (p.criteria.some(x=>x.label==='지원 대상')&&dts.includes('누가 이용할 수 있나요?')) fails.push(tag+' 대상이 두 곳');
              if (p.criteria.some(x=>x.label==='신청 기한'||x.label==='지원 기간')&&dts.includes('언제 신청하나요?')) fails.push(tag+' 기한이 두 곳');
            }
            if (p.contactStatus) {
              const btns=[...li.querySelectorAll('.channel-row > a')];
              if (!btns.length||btns[0].href.startsWith('tel:')||!btns[0].classList.contains('btn-primary')) fails.push(tag+' 권하는 경로가 첫 주 버튼');
              if (!unv||!unv.href.startsWith('tel:')||btns.indexOf(unv)!==btns.length-1||unv.classList.contains('btn-primary')) fails.push(tag+' 확인 전 번호는 맨 뒤 보조 버튼');
              else {
                if (!unv.textContent.includes('기존 번호(확인 필요)')) fails.push(tag+' 확인 전 번호 글자');
                if (getComputedStyle(unv).borderTopStyle!=='dashed') fails.push(tag+' 점선 테두리');
                const r=unv.getBoundingClientRect();if (r.height<44||r.right>vw+1) fails.push(tag+' 번호 버튼 크기·위치 '+Math.round(r.height));
              }
              if (!cst||!cst.textContent.includes('현재 운영 여부 확인 전')) fails.push(tag+' 연락처 칸 확인 전 표시');
            }
          });
        }
        document.documentElement.style.fontSize='';App.setRegion('incheon');App.nav('home');
        return {fails,cards,changed};
      },size);
      const tag=' at '+width+'px'+(size?' 200%':'');
      assert.equal(r.cards,192,'all support cards checked'+tag);
      assert.ok(r.changed>=9,'restructured cards present'+tag);
      assert.equal(r.fails.length,0,'support card structure'+tag+': '+JSON.stringify(r.fails.slice(0,8)));
      supportChecks++;supportCards=r.changed;
    }
    // 키보드: 확인 전 번호(contactStatus)가 있는 카드에서 주 버튼 다음 Tab이 확인 전 번호 버튼이고, 초점 표시가 보여요(지금은 해당 데이터가 없어 화면에서만 잠시 붙여 확인)
    {
      await page.setViewportSize({width:375,height:812});
      await page.evaluate(() => {REGIONS.jeonnamgwangju.programs.find(p=>p.t.startsWith('전남권 권역별')).contactStatus='unverified';App.setRegion('jeonnamgwangju');App.nav('support',{supportType:'all',related:null});});
      const li=page.locator('#support-results > .support-item').filter({hasText:'전남권 권역별 교육활동보호 전담변호사'});
      await li.locator('.channel-row > a.btn-primary').focus();
      await page.keyboard.press('Tab');
      const f=await page.evaluate(() => {const a=document.activeElement;const cs=getComputedStyle(a);return {unv:a.classList.contains('btn-unverified'),tel:a.href.startsWith('tel:'),outline:cs.outlineStyle,ow:parseFloat(cs.outlineWidth)};});
      assert.ok(f.unv&&f.tel,'Tab moves from the recommended route to the unverified phone button: '+JSON.stringify(f));
      assert.ok(f.outline!=='none'&&f.ow>=2,'unverified phone button shows a focus ring: '+JSON.stringify(f));
      await page.evaluate(() => {delete REGIONS.jeonnamgwangju.programs.find(p=>p.t.startsWith('전남권 권역별')).contactStatus;App.setRegion('incheon');App.nav('home');});
    }
    // ── 누른 자리와 키보드 초점(다시 그리기 후) ──
    // 펼침·선택은 화면 전체를 다시 그려요. 누른 버튼이 같은 화면 높이에 남고, 키보드 초점이 문서 처음으로 가지 않아야 해요.
    // 다시 그리는 횟수도 세요: 버튼·체크는 한 번, 시·군·구 선택은 결과 칸만 바꿔 0번이에요(전체를 더 그리지 않아요)
    await page.evaluate(() => {window.__qaRenders=0;const r=App.render;App.__qaRender=r;App.render=function(){window.__qaRenders++;return r.apply(this,arguments);};});
    const renders=async fn => {await page.evaluate(() => {window.__qaRenders=0;});await fn();await page.waitForTimeout(60);return page.evaluate(() => window.__qaRenders);};
    const active=() => page.evaluate(() => {const a=document.activeElement;return {tag:a.tagName,id:a.id,cls:a.className,text:(a.innerText||'').replace(/\s+/g,' ').trim(),expanded:a.getAttribute('aria-expanded'),pressed:a.getAttribute('aria-pressed'),current:a.getAttribute('aria-current'),checked:a.checked};});
    let interactionChecks=0;
    for (const width of [375,1280]) {
      await page.setViewportSize({width,height:width<769?812:900});
      const tag=' at '+width+'px';
      // (1) 상황별 도움: 위쪽 큰 상황을 펼친 채 아래 큰 상황을 누르면 위가 접혀도 누른 머리가 그 자리에 남고, 그 상황이 펼쳐져요
      await page.evaluate(() => {App.setRegion('incheon');App.nav('guide',{situ:null,query:'',filters:{}});window.scrollTo(0,0);});
      const heads=page.locator('main .action-list > li > .action-head');
      await heads.nth(1).click();
      const before=await page.evaluate(() => {
        const hs=[...document.querySelectorAll('main .action-list > li > .action-head')];
        const i=hs.findIndex((h,k)=>k>1&&h.getAttribute('aria-expanded')==='false');
        hs[i].scrollIntoView({block:'center'});
        return {i,top:hs[i].getBoundingClientRect().top,docH:document.documentElement.scrollHeight};
      });
      const n1=await renders(() => heads.nth(before.i).click());
      const after=await page.evaluate(i => {const h=document.querySelectorAll('main .action-list > li > .action-head')[i];return {top:h.getBoundingClientRect().top,expanded:h.getAttribute('aria-expanded'),open:document.querySelectorAll('main .action-list > li > .action-head[aria-expanded="true"]').length,docH:document.documentElement.scrollHeight,vh:innerHeight};},before.i);
      assert.ok(before.docH-after.docH>500,'guide scenario must collapse a long group above'+tag);
      assert.equal(after.expanded,'true','tapped situation group opens'+tag);
      assert.equal(after.open,1,'only one situation group open'+tag);
      assert.ok(Math.abs(after.top-before.top)<=2,'tapped group head must stay in place (moved '+Math.round(after.top-before.top)+'px)'+tag);
      assert.equal(n1,1,'one render per group toggle'+tag);
      // 키보드로 다른 큰 상황을 열어도 초점이 그 머리에 남아요
      await heads.nth(0).focus();
      await page.keyboard.press('Enter');
      let a=await active();
      assert.ok(a.cls==='action-head'&&a.expanded==='true','situation group keeps keyboard focus'+tag+': '+JSON.stringify(a));
      // (2) 대응 절차 체크박스: Space로 체크해도 초점이 그 체크박스에 남고, Tab은 다음 체크박스로 가요
      await page.evaluate(() => {App.nav('proc',{step:0});window.scrollTo(0,0);});
      const boxes=page.locator('main .check-list input[type=checkbox]');
      const firstId=await boxes.nth(0).getAttribute('id');const secondId=await boxes.nth(1).getAttribute('id');
      const was=await boxes.nth(0).isChecked();
      await boxes.nth(0).focus();
      const n2=await renders(() => page.keyboard.press('Space'));
      a=await active();
      assert.ok(firstId&&a.id===firstId&&a.checked===!was,'procedure checkbox keeps focus and toggles'+tag+': '+JSON.stringify(a));
      assert.equal(n2,1,'one render per checkbox'+tag);
      await page.keyboard.press('Tab');
      a=await active();
      assert.equal(a.id,secondId,'Tab after checking moves to the next checkbox'+tag);
      await page.keyboard.press('Shift+Tab');await page.keyboard.press('Space');
      assert.equal(await boxes.nth(0).isChecked(),was,'checkbox restored'+tag);
      // (3) 대응 단계 버튼: Enter로 단계를 바꿔도 초점이 그 단계 버튼에 남아요
      await page.locator('main .stepper-btn').nth(1).focus();
      const n3=await renders(() => page.keyboard.press('Enter'));
      a=await active();
      assert.ok(a.cls.includes('stepper-btn')&&a.current==='step','stepper keeps keyboard focus'+tag+': '+JSON.stringify(a));
      assert.equal(n3,1);
      // (4) 지원 찾기 유형 칩: Enter로 골라도 초점이 그 칩에 남아요
      await page.evaluate(() => {App.nav('support',{supportType:'all',related:null});window.scrollTo(0,0);});
      const chip=page.locator('main .chip-row .chip').nth(2);
      const chipLabel=(await chip.innerText()).replace(/\s+/g,' ').trim();
      await chip.focus();
      const n4=await renders(() => page.keyboard.press('Enter'));
      a=await active();
      assert.ok(a.cls.includes('chip')&&a.pressed==='true'&&a.text===chipLabel,'support type chip keeps keyboard focus'+tag+': '+JSON.stringify(a));
      assert.equal(n4,1);
      // (5) 회복·보호 비교 칩
      await page.evaluate(() => {App.nav('care',{benefit:null,compare:null});window.scrollTo(0,0);});
      await page.locator('main .chip[aria-expanded]').first().focus();
      await page.keyboard.press('Enter');
      a=await active();
      assert.ok(a.cls.includes('chip')&&a.expanded==='true','comparison chip keeps keyboard focus'+tag+': '+JSON.stringify(a));
      // (6) 상황별 도움 상세 조건 칩
      await page.evaluate(() => {App.nav('guide',{situ:null,query:'',filters:{},filterOpen:true});window.scrollTo(0,0);});
      await page.locator('main [onclick^="App.toggleFilter"]:not([disabled])').first().focus();
      await page.keyboard.press('Enter');
      a=await active();
      assert.ok(a.cls.includes('chip')&&a.pressed==='true','filter chip keeps keyboard focus'+tag+': '+JSON.stringify(a));
      await page.evaluate(() => App.clearFilters());
      // (7) 내 교육지원청 찾기: 시·군·구를 바꿔도 선택 상자에 초점이 남고(전체를 다시 그리지 않아요) 결과 칸에 교육지원청이 보여요.
      //     화살표 키로 다음 시·군·구를 차례로 볼 수 있어요
      await page.evaluate(() => {App.nav('home');App.setState({area:''});window.scrollTo(0,0);});
      await page.focus('#finder-area');
      const n7=await renders(() => page.selectOption('#finder-area',{index:2}));
      const pick=await page.evaluate(() => ({focus:document.activeElement.id,area:App.state.area,result:(document.querySelector('#finder .result .result-title')||{}).textContent||'',live:(document.querySelector('#finder .result')||{getAttribute:()=>null}).getAttribute('aria-live')}));
      assert.ok(pick.focus==='finder-area'&&pick.area&&pick.result,'area select keeps focus and shows the office'+tag+': '+JSON.stringify(pick));
      assert.equal(pick.live,'polite','finder result stays a polite live region'+tag);
      assert.equal(n7,0,'area select must not re-render the whole page'+tag);
      const firstArea=pick.area;
      await page.keyboard.press('ArrowDown');await page.waitForTimeout(60);
      const next=await page.evaluate(() => ({focus:document.activeElement.id,area:App.state.area}));
      assert.ok(next.focus==='finder-area'&&next.area&&next.area!==firstArea,'arrow key moves to the next area with focus kept'+tag+': '+JSON.stringify(next));
      await page.evaluate(() => App.setState({area:''}));
      // (8) 다른 메뉴로 가면 지금처럼 맨 위에서 시작해요(누른 자리 지키기는 같은 화면 안에서만)
      await page.evaluate(() => {App.nav('guide',{situ:null});window.scrollTo(0,1200);});
      const navBtn=width<769?page.locator('.bottom-nav .bn-btn').nth(4):page.locator('.main-nav button, .main-nav a').nth(4);
      await navBtn.click();await page.waitForTimeout(60);
      const moved=await page.evaluate(() => ({page:App.state.page,y:Math.round(scrollY)}));
      assert.ok(moved.page==='support'&&moved.y===0,'menu change still starts at the top'+tag+': '+JSON.stringify(moved));
      interactionChecks++;
    }
    await page.evaluate(() => {App.render=App.__qaRender;delete App.__qaRender;App.setRegion('incheon');App.nav('home');});
    // 지역 선택 화면: 너비 7개 × 글자 100·200%. 칸 수는 너비로 정해요(마지막 줄만 덜 차도 돼요). 지역명 줄바꿈·넘침·누르는 영역·높이·가로 넘침
    let chooserChecks=0;
    for (const width of [375,480,768,769,1024,1280,1440]) for (const size of ['','32px']) {
      await page.setViewportSize({width,height:900});
      const r=await page.evaluate(async size => {
        App.setRegion('incheon');App.setState({onboarding:false});
        document.documentElement.style.fontSize=size;App.openRegionChooser();
        await new Promise(res=>setTimeout(res,80));
        const cards=[...document.querySelectorAll('.region-card')];const rows={};
        cards.forEach(c=>{const t=Math.round(c.getBoundingClientRect().top);rows[t]=(rows[t]||0)+1;});
        const per=Object.keys(rows).sort((a,b)=>a-b).map(k=>rows[k]);const cols=Math.max(...per);
        const hs=cards.map(c=>c.getBoundingClientRect().height);
        const out={n:cards.length,per,cols,
          partialRow:per.slice(0,-1).some(n=>n!==cols),
          wrapped:cards.filter(c=>{const n=c.querySelector('.region-card-name');return n.getBoundingClientRect().height>parseFloat(getComputedStyle(n).lineHeight)*1.5;}).length,
          over:cards.filter(c=>c.scrollWidth-c.clientWidth>1).length,
          small:cards.filter(c=>{const q=c.getBoundingClientRect();return q.width<44||q.height<44;}).length,
          height:Math.max(...hs)-Math.min(...hs),
          hscroll:document.documentElement.scrollWidth-document.documentElement.clientWidth};
        App.closeRegionChooser();document.documentElement.style.fontSize='';
        return out;
      },size);
      const tag='chooser '+width+'px '+(size?'200%':'100%')+' '+r.per.join('·');
      assert.equal(r.n,16,tag);assert.equal(r.cols, width<=480?2:width<1024?3:4, tag+' unexpected column count');assert.ok(!r.partialRow,tag+' rows before the last must be full');
      assert.equal(r.wrapped,0,tag+' region name wrapped');assert.equal(r.over,0,tag+' card overflow');
      assert.equal(r.small,0,tag+' card under 44px');assert.ok(r.height<=1,tag+' card heights differ');assert.ok(r.hscroll<=0,tag+' horizontal overflow');
      chooserChecks++;
    }
    // PR #20: 첫 화면 PC 4×4와 제도 세부 항목 시각적 위계, 실제 전화 링크를 별도로 회귀 확인.
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900});
      await page.evaluate(() => { App.setRegion('incheon'); App.setState({onboarding:false}); App.nav('home'); App.openRegionChooser(); });
      await page.screenshot({path:path.join(SCREEN_DIR,'region-chooser-'+width+'.png'),fullPage:true});
      const layout = await page.evaluate(() => {
        const cards=[...document.querySelectorAll('.region-card')];
        const rows={};for(const card of cards){const y=Math.round(card.getBoundingClientRect().top);rows[y]=(rows[y]||0)+1;}
        return {total:cards.length,rows:Object.values(rows),scroll:document.documentElement.scrollWidth-document.documentElement.clientWidth};
      });
      assert.equal(layout.total,16);
      if (width===1440) assert.deepEqual(layout.rows,[4,4,4,4],'desktop must use exact 4×4 arrangement');
      assert.equal(layout.scroll,0,'region chooser horizontal overflow');
      await page.evaluate(() => App.closeRegionChooser());

      await page.evaluate(() => {App.setRegion('incheon');App.openBenefit('official-sick-leave');});
      const benefit = await page.evaluate(() => {
        const root=document.querySelector('#bf-official-sick-leave');
        const when=root && root.querySelector('[data-field="when"]');
        const apply=root && root.querySelector('[data-field="apply"]');
        // 핵심 질문(언제·어떻게 신청)은 색 상자 대신 제목(dt)의 굵기·색으로 나머지 항목과 구분해요
        const dtStyle=el=>{const dt=el&&el.querySelector('dt');if(!dt)return '';const s=getComputedStyle(dt);return s.fontWeight+' '+s.color;};
        const plain=root && [...root.querySelectorAll('.facts > div')].find(d=>!['when','apply'].includes(d.dataset.field));
        return {when:!!when,apply:!!apply,
          whenDt:dtStyle(when),applyDt:dtStyle(apply),plainDt:dtStyle(plain),
          overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
          text:apply?apply.innerText:''};
      });
      assert.ok(benefit.when && benefit.apply,'both benefit questions should have separate blocks');
      assert.ok(benefit.whenDt && benefit.whenDt===benefit.applyDt,'benefit key questions must share one emphasis style');
      assert.ok(benefit.plainDt && benefit.whenDt!==benefit.plainDt,'benefit key questions must stand out from other fields');
      assert.ok(benefit.text.includes('경미한'),'six-day exception needs minor-injury qualification');
      assert.ok(benefit.overflow<=1,'benefit detail horizontal overflow');
      await page.screenshot({path:path.join(SCREEN_DIR,'benefit-detail-'+width+'.png')});
    }
    await page.evaluate(() => {
      App.setRegion('incheon');
      App.nav('guide',{situ:'situ:refusal-to-leave-occupation'});
    });
    const contacts=await page.evaluate(() => {
      const block=document.querySelector('.situ-supports');
      return block?[...block.querySelectorAll('.facts a[href^="tel:"]')].map(a=>a.getAttribute('href')):[];
    });
    assert.ok(contacts.includes('tel:112') && contacts.includes('tel:0321395'),
      'situation support panel must link 112 and verified Incheon hotline separately');
    assert.equal(errors.length,0,'Uncaught browser errors: '+JSON.stringify(errors));
    console.log('PASS 1040/1040 responsive UI combinations (13 widths, element-level overflow), 200% text 12 pages + '+text200+'/880 element-level (11 widths × 16 regions × 5 menus), update dialog '+dialogChecks+'/16, update history '+historyChecks+'/8 (10·30·50·100 records × 2 widths), support card structure '+supportChecks+'/4 (16 regions × 2 widths × 100·200%, '+supportCards+' restructured cards + unverified-phone keyboard order), 100% header one line '+header100+'/1040 + 200% header ≤20% and resize re-fit, focus and scroll interactions '+interactionChecks+'/2 widths, region chooser '+chooserChecks+'/14 (7 widths × 100·200%), 3 screenshots, zero browser JS errors');
  } finally {
    await page.close();await browser.close();await new Promise(resolve=>server.close(resolve));
  }
})().catch(error => {console.error(error);process.exitCode=1;});