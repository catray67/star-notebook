# 給 GPT 的交接說明：重做《星域創世紀》的 3D 畫面

這份說明只處理一件事：**3D 街區「弧光灣」的畫面**。題目、AI 讀題、複習排程、存檔都已經做好，請不要改。

- 正式網站：https://catray67.github.io/star-notebook/
- 畫面比較頁：https://catray67.github.io/star-notebook/look.html
- 全部程式：https://github.com/catray67/star-notebook （可下載 ZIP：`/archive/refs/heads/main.zip`）

## 你要交的東西

放在 `D:\ChatGPT\OWEN\world-gpt\`，不要動其他資料夾，也不要自己上傳：

1. `world-gpt.js`：可以直接在瀏覽器執行的單一檔案（函式庫一起打包進去）。
2. `src/`：原始碼。
3. 三張截圖：手機直向的城市、手機直向的開車、電腦的城市。

本機預覽：下載專案後，把 `world-gpt.js` 放進 `app/`，用本機伺服器打開 `look.html`，按「GPT 版」。

## 畫風（家長的要求）

- **介於真實和可愛童真之間，不要太卡通。**
- 目前這版的方向是「精緻的模型玩具」：材質、光影、反射真實，造型圓潤。你可以用自己的想法，不必和這版一樣。
- 不可以使用有版權的模型、角色、商標或圖片。只用自己做的，或確認是 CC0 的素材，並列出來源。

## 一定要一樣的介面

檔案執行後要有 `window.World`：

```js
window.World = {
  ok(),                       // 裝置能不能顯示 3D，回傳 true／false
  start(host, state, opt)     // 在 host 這個元素裡放一個 canvas，回傳控制物件
}
```

`state`（由網站提供，只能讀）：

| 欄位 | 意思 | 畫面上要看得到 |
|---|---|---|
| `windows` | 每一題的狀態陣列，最多 96 個：`saved` 收好、`fixed` 已訂正、`lit` 換新題也會、`gold` 長期記得 | 錯題大樓的一扇窗，四種狀態要分得出來 |
| `lamps` | 自己解開新題的數量 | 路邊亮著的路燈數 |
| `gold` | 長期記得的數量 | 夜空裡的金色星星，或同樣明顯的成果 |
| `own` | 已經擁有的東西，鍵值可能有 `garage` `bay` `tyre` `cell` `motor` `boost` | 沒有 `garage` 時顯示工地，進度看 `mat`（0～10） |
| `mat` | 建材數 | 工地進度 |
| `color` | 車子顏色，例如 `#ffb23e` | 車身顏色 |
| `trace`、`ghost` | 上次最快那趟，`[[x, z, 方向], …]`，每 0.1 秒一筆，可能是 `null` | 白岩上的光跡、半透明的對手車 |

`opt`：`drive` 為 `true` 是開車，否則是城市風景（車子自己沿路行駛，鏡頭慢慢移動）。

開車時要呼叫：

- `opt.onStart()`：車子第一次動
- `opt.onLoad()`：到東站裝好鏡片
- `opt.onTick({time, power, cell, speed, phase, going, over})`：大約每 0.08 秒一次。`power` 是剩餘電量，`cell` 是總電量，`speed` 是時速，`phase` 0 是去程、1 是回程
- `opt.onFinish({time, power, cell, run})`：回到車庫，`run` 是這趟的路線，格式和 `ghost` 相同

`start` 回傳的物件要有：

- `input`：`{steer:-1～1, gas:0～1, brake:0～1, boost:0～1}`，網站會直接改這些值
- `pause(true／false)`、`view()` 切換俯瞰、`rescue()` 回到路上、`stop()` 完全停止並釋放記憶體
- 鍵盤方向鍵和 WASD 也要能開

## 玩法要保留

- 從車庫出發，開到東站裝鏡片，再開回車庫。中間有兩條路：**近路要爬坡、耗電多；遠路平、比較長。**
- 沒有電只會變慢，不會失敗。撞到東西不扣任何東西。
- 改裝要感覺得出來：`tyre` 比較不打滑、`cell` 電量 10 變 14、`motor` 更快、`boost` 可以噴射。
- 開車時不出現題目，也不要有抽獎、倒數催促或連續登入的設計。

## 技術條件

- iPhone 的 Safari 要能順順地跑（WebGL2）。檔案不超過 1.5 MB，不能連到任何外部網址。
- 城市風景模式要省電，最多每秒 30 格。
- 手機直向、橫向和電腦都要好看。
