'use strict';
// Watch only the visible starting screen in this tab. A slow transaction may still finish.
(()=>{
  let timer;
  const waiting=()=>document.querySelector('#app:not([hidden]) > #starting');
  function watch(){
    clearTimeout(timer);
    if(!waiting()){document.removeEventListener('visibilitychange',watch);return;}
    if(!document.hidden)timer=setTimeout(help,7000);
  }
  function help(){
    const box=waiting();
    if(document.hidden||!box||!box.getClientRects().length)return;
    document.removeEventListener('visibilitychange',watch);
    const reading=box.dataset.phase==='read';
    box.innerHTML='<h1>還在開啟錯題本</h1><p>'+
      (reading?'正在等這台裝置讀取資料。可以先把其他的分頁關掉，讓這一頁繼續開啟。':'正在下載程式，請確認網路連線。')+
      '</p><p>如果還是沒開啟，可以手動重試。已儲存的題目會保留。</p>'+
      '<p><button type="button" class="primary">重新打開</button></p>';
    box.querySelector('button').onclick=()=>location.reload();
    if(typeof Report!=='undefined'&&typeof Report.log==='function')Report.log('啟動畫面等待超過 7 秒',reading?'讀取本機資料':'載入程式');
  }
  document.addEventListener('visibilitychange',watch);
  watch();
})();
