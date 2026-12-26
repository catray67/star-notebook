'use strict';
// Keep the shared link and QR free of invitation codes, student IDs and fragments.
function createInstallGuide({panel,apple,chatApp,standalone,member}){
  const {icon}=Art,site='https://catray67.github.io/star-notebook/';
  const qr='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAN4AAADeCAAAAAB3DOFrAAACWElEQVR4nO3QQZLbMAwEQP//08nVKS6QoaS1BFfPSUWBAJqvP1+d190L/G7wJgdvcvAmB29y8CYHb3LwJgdvcvAmB29y8Can5L3ivNdvDF7uVj3zHfDw8PCewDu/4vr3WP9jNXhZazy8czv88Peq1oN51eoVIwFXE6v++Q54eHh4U3h9TfK36omHh4f3rbxq3QTZd8PDw8ObyMtr/jOsXXe3WzTx2LWqBg/v3A7//D12rarBexIvSbX6Vd/5Dnh4eHj38nZTDavG79Yf3OqyRnhn6g9udVkjvDP1B7e6rNEs3vuYdZXXkmOrV5V9fXIXDw8P7wm8hFr16WF5kifAw8PDu5eXI/v0vN3KfDoeHh7e53nVeT+sXzH5uwFoa/Dw8PA+yVsv92slJ1WH/CRn4+Hh4X2et7tQNXLlJZ13e+Lh4eE9gZeM7E+uYuPh4eFN5OWD32/l3/kO1ZTybt4a74fBeFE3vJ/u5q2/kFettY6savpbCaPviYeHh/dkXo/J1+3v5g+Hh4eH9zRev3Q/bD3v08/twXh4eHjP4SWkqrKv6Z+gh+Hh4eE9n5cwojHFA50JHh4e3jN5earBZx6i6pNT8bLg4eFdw+vbra0rWL90NbHqsN0TDw8P7+O8ZKFq/BlGfqufiIeHh3cX77UkX6Xvs3aoapJ98PDw8GbxdhfdWDF4Djw8PLzpvGpkct5PyWfh4eHh3cvLa6qT6oGSdXcfEQ8PD+9eXpKqfj1Pnil5Djw8PLxn8r4jeJODNzl4k4M3OXiTgzc5eJODNzl4k4M3OXiT8+W8vxAgR+o4Y2iEAAAAAElFTkSuQmCC';
  const ua=navigator.userAgent;
  const android=/Android/i.test(ua)||navigator.userAgentData?.platform==='Android';
  const device=apple?'ios':android?'android':'desktop';
  const webview=chatApp||/;\s*wv\)|MicroMessenger|TikTok|BytedanceWebview/i.test(ua);
  const iosOther=/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\//i.test(ua);
  const otherAndroid=!/Chrome\//i.test(ua)||/EdgA|SamsungBrowser|OPR\//i.test(ua);
  const mode=matchMedia('(display-mode: standalone)');
  const inside=()=>standalone()||matchMedia('(display-mode: minimal-ui)').matches;
  const active=()=>panel.open&&panel.classList.contains('installGuide');
  let installed=false,offer=null,platform,asking=false;
  function entry(){
    if(installed||inside())return '';
    const hint=webview?'安裝教學':apple?(/iPad|Macintosh/i.test(ua)?'iPad':'iPhone'):android?'Android':'手機掃碼';
    return `<button type="button" class="installEntry" data-install="open" aria-haspopup="dialog" aria-label="加入手機桌面">
      <img src="app/icon.png" width="34" height="34" alt=""><strong>加入手機桌面</strong><span>${hint}</span>${icon('right',18)}</button>`;
  }
  function refresh(){
    const button=document.querySelector('.installEntry');
    if(button)button.hidden=installed||inside();
    if(!active())return;
    const native=panel.querySelector('[data-install="native"]');
    native.hidden=!offer||platform!=='android'||installed;
    native.disabled=asking;
    if(installed){
      panel.querySelector('.installHelp').hidden=true;
      panel.querySelector('.installDone').hidden=false;
    }
  }
  // Only intercept a real Android install offer. User activation is required by prompt().
  if(device==='android'&&!webview){
    window.addEventListener('beforeinstallprompt',event=>{
      if(inside()||installed||typeof event.prompt!=='function')return;
      event.preventDefault();offer=event;refresh();
    });
  }
  window.addEventListener('appinstalled',()=>{installed=true;offer=null;refresh();});
  mode.addEventListener?.('change',refresh);
  function notice(text){
    if(active())panel.querySelector('.installStatus').textContent=text;
  }
  async function ask(){
    if(asking||!offer||platform!=='android'||installed)return;
    const prompt=offer;
    offer=null;asking=true;refresh();
    try{
      const result=await prompt.prompt()||await prompt.userChoice;
      if(!installed)notice(result?.outcome==='accepted'?'請等手機完成安裝，再到桌面找「星域錯題本」。':'已取消安裝。之後也可以照上面的步驟加入。');
    }catch{
      notice('瀏覽器沒有開啟安裝視窗，請改用上方的選單步驟。');
    }finally{asking=false;refresh();}
  }
  async function copy(){
    try{
      await navigator.clipboard.writeText(site);
      notice('已複製網址，請貼到手機的 Safari 或 Chrome。');
    }catch{
      if(!active())return;
      const input=panel.querySelector('.installURL');
      input.hidden=false;input.focus();input.select();
      notice('請長按或選取上方網址，再選「複製」。');
    }
  }
  function select(which){
    platform=which;
    const ios=platform==='ios',browser=ios?'Safari':'Chrome';
    const here=platform===device;
    const other=here&&(ios?iosOther:otherAndroid);
    const start=webview?`點畫面角落的 <b>⋯</b>，選「用外部瀏覽器開啟」，或複製網址到 <b>${browser}</b>。`
      :other?`先複製下方網址，再貼到 <b>${browser}</b> 開啟。`
      :ios?'點 <b>Safari</b> 的「分享」<svg class="installShare" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V2m-4 4 4-4 4 4M7 10H4v12h16V10h-3"/></svg>。若沒看到，先點頁面選單。'
      :'點 <b>Chrome</b> 右上角的 <b>⋮</b>。';
    const steps=ios?[start,(webview||other?'在 Safari 點「分享」，再':'')+'往下找 <b>「加入主畫面」</b>。找不到時，點最下方「編輯動作」。',
      '若有「打開為網頁 App」，請開啟它，再點 <b>「加入」</b>。']
      :[start,(webview||other?'在 Chrome 點右上角 <b>⋮</b>，再':'')+'選 <b>「安裝並建立捷徑」</b> 或 <b>「加到主畫面」</b>。',
      '點 <b>「安裝」</b> 並確認。若只有「建立捷徑」，也能加到桌面。'];
    panel.querySelectorAll('[data-device]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.device===platform)));
    panel.querySelector('.installSteps').innerHTML=steps.map(item=>`<li><span>${item}</span></li>`).join('');
    panel.querySelector('.installURL').hidden=true;
    notice('');refresh();
  }
  function show(){
    if(panel.open||installed||inside())return;
    const desktop=device==='desktop'&&!webview;
    const help=chatApp?'請先用手機瀏覽器開啟，避免把題目存到聊天 App 裡。':member()?'從桌面開啟後，請登入原本的帳號接續學習。':'訪客的題目只存在原瀏覽器。已有錯題請先到「我的 → 備份與還原」備份。';
    panel.className='installGuide';
    panel.setAttribute('aria-labelledby','installTitle');
    panel.innerHTML=`<div class="dialogtop"><h2 id="installTitle">加入手機桌面</h2><button type="button" class="iconbtn" data-install="close" aria-label="關閉">${icon('close')}</button></div>
      <div class="installHelp">
        <div class="installPreview${desktop?' withQR':''}">
          <img src="${desktop?qr:'app/icon.png'}" alt="${desktop?'星域錯題本網站 QR Code':''}">
          <div><strong>${desktop?'用手機相機掃碼':'星域錯題本'}</strong>
          <p>${desktop?'在手機上開啟網頁，再依照下方步驟加入桌面。':'加入後，點桌面圖示就能開始複習。'}</p></div>
        </div>
        <div class="installSwitch" role="group" aria-label="選擇手機系統">
          <button type="button" data-device="ios">iPhone / iPad</button>
          <button type="button" data-device="android">Android</button>
        </div>
        <button type="button" class="primary" data-install="native" hidden>${icon('download')}立即安裝</button>
        <ol class="installSteps" aria-live="polite"></ol>
        <p class="installNote">${icon('lock',16)}<span>${help}</span></p>
        <input type="text" aria-label="網站網址" readonly hidden class="installURL" value="${site}">
        <p class="installStatus" role="status"></p>
        <div class="installActions"><button type="button" class="soft" data-install="copy">複製網址</button><button type="button" class="primary" data-install="close">知道了</button></div>
      </div>
      <div class="installDone" role="status" hidden><h3>已安裝星域錯題本</h3><p>回到手機桌面，點選星域錯題本就能開始複習。</p><button type="button" data-install="close" class="primary">完成</button></div>`;
    select(device==='android'?'android':'ios');
    panel.addEventListener('close',()=>{if(!panel.open)panel.removeAttribute('aria-labelledby');},{once:true});
    panel.showModal();panel.scrollTop=0;refresh();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-install],[data-device]');
    if(!b||b.disabled)return;
    if(b.dataset.install==='open')return show();
    if(!active()||!panel.contains(b))return;
    if(b.dataset.device)return select(b.dataset.device);
    if(b.dataset.install==='close')panel.close();
    if(b.dataset.install==='copy')copy();
    if(b.dataset.install==='native')ask();
  });
  return {entry};
}
