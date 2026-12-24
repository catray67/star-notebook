# 星域錯題本

學生自己的錯題複習本。拍下考卷，AI 把題目讀出來重新排版，再依複習日練習。

用邀請碼加入的會員，題目、照片和進度存在自己的裝置，並同步到 Supabase（日本東京）的私人空間；沒有網路時照樣能練習。訪客的資料只留在自己的裝置。

會員使用 AI 讀題時，照片經由網站的伺服器傳給 OpenAI。金鑰只放在伺服器，不在這個專案裡。雲端的規則和程式在 `cloud/`。

數學式排版使用 KaTeX（MIT 授權，見 app/katex/LICENSE）。

3D 弧光灣 app/world.js 由 GPT 製作，使用 three.js（MIT 授權）。前一版在 app/world-model.js，原始碼是 src/world.js，只給比較頁用。

寫實版 3D 街區另外使用 cannon-es（MIT 授權）做物理運算。原始碼在 src/real/，打包成 app/world-real.js，目前只放在比較頁 look.html。車身由 src/real/car-tool.mjs 算出，全部是自己做的造型。

三個荒星樣板（月背星原、赤帆原、初曦港）原始碼在 src/nova/，打包成 app/world-nova.js，用 `opt.theme` 選星球，也只放在 look.html。探勘車由 src/nova/rover-tool.mjs 算出，全部是自己做的造型。

做網站的人請先看 HANDOFF.md，開場文字在 docs/opening.md。
