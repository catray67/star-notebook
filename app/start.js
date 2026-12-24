'use strict';
// Runs before everything else. If the notebook has not opened after a few seconds,
// try once more, then say what to do. Nobody is left looking at a page without a button.
(()=>{
  const spot='star-retry',waiting=()=>document.querySelector('#starting');
  const reload=()=>location.reload();
  setTimeout(()=>{
    const box=waiting();
    if(!box)return;
    let last=0;
    try{localStorage.setItem('star-stuck',(Number(localStorage.getItem('star-stuck'))||0)+1);}catch{/* private window */}
    try{last=Number(sessionStorage.getItem(spot))||0;sessionStorage.setItem(spot,Date.now());}catch{last=Date.now();}
    if(Date.now()-last>60000)return reload();
    box.innerHTML='<h1>還差一步</h1><p>這台裝置上，可能有另一個「星域創世紀」分頁還開著。</p>'+
      '<p>請把其他的分頁關掉，只留這一頁，再按下面的按鈕。</p><p><button type="button" class="primary">重新打開</button></p>'+
      '<p class="fine">還是不行的話，把瀏覽器整個關掉再開。題目都還在，不會不見。</p>';
    box.querySelector('button').onclick=reload;
  },7000);
})();
