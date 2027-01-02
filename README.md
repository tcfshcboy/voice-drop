# 🍡 靠北臺中一中 · Voice Drop v4

正式前端由 main 的 GitHub Actions 建置並發佈至 [GitHub Pages](https://tcfshcboy.github.io/voice-drop/)。投稿與管理頁共用同一個前端，伺服器在 Sites 獨立運行，透過 Google 登入核對身分並連接私有的試算表與附件。應用程式密鑰只能存於後端。

## 使用與驗收

[正式投稿](https://tcfshcboy.github.io/voice-drop/) 需要經驗證的 Google 帳號。表單和附件使用獨立的私有空間，未搬移 v3 和測試稿。稿號延續既有計數，避免新舊回執重號。Google 信箱及帳號識別碼會隨投稿保存，撤文與資料刪除要分別處理。

使用 Node.js 24，在乾淨的工作目錄執行 `npm ci`、`npm test`、`npm run build:pages`、`node server/check-pages.mjs dist /voice-drop/`。只發佈 dist。分支及 PR 只執行驗證，main 的推送才會更新 Pages。API 變更需另行發佈 Sites，再上線相應前端。Google 的授權 JavaScript 來源與後端的跨網域白名單使用 https://tcfshcboy.github.io，該來源下其他專案也應限制寫入權限。跨網域許可不取代後端 Google 憑證及管理員檢查。

正式 Sites 版本使用 Node.js 24 執行 `npm ci`、`npm test`、`npx tsc --noEmit`、`npx vite build --mode live --outDir dist/client`、`node server/sites.mjs dist`。只部署 dist/client 與 dist/server。正式 Worker 以 /api/live/ 處理請求，拒絕舊版 /api/ 直接呼叫。正式環境允許經 Google 驗證的投稿者，審稿仍限指定帳號。請勿將此打包指令用於隔離測試。

若需暫時回復 Sites 備援入口，從 backup/before-pages-v4-00e2a2c 取回原樣的 index.html。CI 會辨認此版本，保留根目錄轉址並部署 /voice-drop/check/ 驗收頁。此模式只限小編，伺服器會核對身分及投稿格式，審稿和回執僅存在單一分頁，不會寫入正式收件表。恢復 v4 入口後，驗收頁即停止部署。切勿還原或清空收件資料。

- 投稿首頁在 /voice-drop/。審稿入口請收藏 /voice-drop/#/admin。投稿頁不提供後台按鈕，管理 API 每次核驗身分。
- 「公告」工作表的 A2 為標題，B2 為內文，C2 為顯示日期，D2 填「是」或勾選核取方塊即啟用。空白內文不顯示。日期只是標示，不排程。練習版不讀試算表。
- 短稿號從 VD-000001 起算。不要刪除或重設 VD_SEQUENCE。跳號可能是寫入失敗，請以已收到的回執為準。長 ID 用於資料關聯，不提供公開查稿功能。
- 系統依 Google 信箱和學校網域判斷身分。小編可在待審時修正顯示身分，會重選底板，保留驗證結果與 H 欄原值。對調兩版會連同格式和附件一起交換。待發布可一鍵標記已發布，網址選填。取消標記只更正內部狀態。
- 追加小編字體時請先確認允許網頁嵌入及成品使用，將字檔及授權加入 public/fonts，在 src/style.css 增加 @font-face，並在 src/model.ts 的 fonts 末端追加名稱與 family。舊項目順序不可調動。投稿固定第一項粉圓。

## 開發與驗證

使用 Node.js 24，執行 npm ci、npm test、npm run build。接著執行 npm run demo，開啟 http://127.0.0.1:43787/ 。此模式僅監聽本機，透過記憶體內的 Google 服務替身執行 server/Bridge.gs，重啟即清空。前端開發可另外執行 npm run dev。

另可執行 npx vite build --mode practice 建立單一分頁內的操作練習版。這是純前端示範，重新整理會清空。不含 API、登入驗證或雲端儲存，絕不可用來收真稿。部署正式測試前需重新執行 npm run build。

## 隔離測試服務

1. 為試用新建未共用的 Google Sheet 與 My Drive 私有資料夾。不要沿用真實回覆表或附件。第一張工作表 A1 至 M1 依序填入下行以定位欄位。

```
時間戳記	同意規則	投稿分類	投稿內容	有無圖片	圖片連結	投稿信箱	投稿身份	外部媒體連結	第 1 欄	VD_ID	VD_RECORD	VD_REQUEST
```

2. 原資料格式 A 到 I 不變，J 保留，K 到 M 是 v4 專用欄。僅列出有 v4 識別碼的資料。新表如需公告，另建「公告」工作表，A2 至 D2 分別為標題、內文、顯示日期與「是」。管理者不要直接編輯紀錄欄。
3. 在測試表綁定獨立 Apps Script，使用 server/Bridge.gs。指令碼屬性設定 SPREADSHEET_ID、SHEET_ID（工作表 gid）、PRIVATE_FOLDER_ID 與高熵的 GAS_SECRET（至少 32 字元）。只使用獨立測試部署。Web App 以擁有者執行，由後端轉送請求，連線使用 HTTPS 和共同密鑰。未授權請求不能讀取資料。勿把密鑰放在程式、瀏覽器或 Git。
4. 部署同站 API 時以私密環境設定 GAS_URL、GAS_SECRET、GOOGLE_CLIENT_ID 與 ADMIN_SUB（指定 Google 管理帳號的 sub）。尚未指定 ADMIN_SUB 時，測試可用 ADMIN_GMAIL 限定一個經 Google 簽署驗證的 Gmail 地址。SCHOOL_HD 預設 std.tcfsh.tc.edu.tw，實測學校帳號後再確認。Google Web OAuth client 僅新增測試站的精確來源。不可將模擬登入部署為真實服務。
5. Worker 進入點為 server/worker.ts，設定見 wrangler.jsonc。正式打包用 npm run build。也可在本機設定相同環境變數後以 npm start 驗證。前端只取得 Google client ID，後端核對 Google 簽發的身分及每次管理操作。切換正式服務前需額外核對權限、配額與主機限制。
6. 先用假資料分別測試純文字、連結、圖片、影片、雙版、錯誤附件、逾時重送、同時修改、不同 Google 身分與一般帳戶嘗試進入後台。確認拿到回執的稿件都能在管理端開啟。正式 v3 附件權限與歷史稿件要另外盤點。

## 產品邊界

投稿端固定粉圓。小編能使用粉圓、芫荽、系統黑體、生活與隨峰，輸出由當前瀏覽器產生，裝置的字型與表情符號可能有差異。特殊件須人工處理。此版支援核准與手動發布紀錄，不會對社群平台發文。移除為可復原的封存。撤文指引已依客戶提供的私訊流程更新。

附件總量上限 16 MiB，JPG、PNG、GIF、WebP、MP4、WebM。檔頭檢查並非完整內容審查。若有疑似寫入中斷，先用原請求重試並核對私有附件及稿號，勿批次清除。操作紀錄保留原稿、當前版本和版次，不提供完整歷次還原。一般審稿清單不提供投稿者信箱。

字體授權見 public/fonts 下的四份 OFL 文字檔。生活取自 [justfont 簡語生活體](https://github.com/justfont/AbbrFesFont)，圖卡以字素為單位繪製來避免連字縮寫。隨峰取自 [cjkFonts 隨峰體 Beta 0.102](https://cjkfonts.io/blog/ThePeakFont)。底板為客戶提供的專案素材。
