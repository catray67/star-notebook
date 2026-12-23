# 星域錯題本

學生自己的錯題複習本。拍下考卷，AI 把題目讀出來重新排版，再依複習日練習。

題目、照片和答案存在使用者自己的裝置。使用 AI 讀題時，照片會以家長自己的金鑰傳給 OpenAI；金鑰只存在該裝置。

數學式排版使用 KaTeX（MIT 授權，見 app/katex/LICENSE）。

3D 街區使用 three.js（MIT 授權）。原始碼在 src/world.js，用 esbuild 打包成 app/world.js。

重做 3D 畫面的人請先看 HANDOFF.md。
