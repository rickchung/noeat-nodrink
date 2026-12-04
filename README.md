# 你的稅金長這樣：把國家預算翻譯成台灣公共議題尺度

![Made with AI](https://img.shields.io/badge/Made%20with-AI-blue)

![A screenshot](figures/screenshot2.png)

[使用範例圖。新聞來源為 pts.org.](https://news.pts.org.tw/article/836636)

> 本專案是在 AI 工具輔助下建立的。程式碼、說明文件與設定檔主要由 AI 生成，並經維護者調整和審查。

看新聞看到「幾百億」已經無感了嗎？這個 Chrome 擴充功能會在政府網站與主要新聞網站上，自動把大額金額（≥ 100 萬元）換算成台灣民生與公共服務的具體尺度，並在金額上方標出換算結果。

## 使用說明

### 特色

- ⚡ 精準掃描文字節點，不覆寫整頁 HTML
- 🎯 滑入或點擊金額即可展開資訊卡，並附官方資料入口與各基準的查證來源
- 🔒 頁面文字只在本機處理，沒有任何伺服器或外部網路請求
- 🌐 預設只在政府與主要新聞網站運作，其他網站由你逐站手動授權

### 能換算什麼?

- **直接發錢**：全台普發現金，每人可分到多少？
- **世代正義**：年輕人買房頭期款、只租不售社會住宅、新生兒養育至大學畢業
- **教育與民生**：國中小營養午餐、台電累積虧損、勞保費、基本工資不吃不喝年數
- 內建基準都能在設定面板修改，也能新增自訂尺度（每單位價格 × 顯示單位）。

### 三步驟開始

1. 安裝後，打開任一篇新聞或政府公告，金額上方就會出現換算結果。
2. 點擊瀏覽器工具列的擴充功能圖示，選擇預設顯示尺度、勾選要放進資訊卡的尺度，或新增自訂尺度。
3. 想在其他網站使用：在該網站開啟設定面板，按「在此網站啟用」並同意授權。

### 預設支援的網站

- `*.gov.tw` 與下列新聞網站：公視新聞。完整清單見 `manifest.json` 的 `content_scripts.matches`。
- 登入、結帳與付款頁面（網址含 `login`、`signin`、`checkout`、`payment` 等）一律排除。
- 其他網站請在該分頁開啟設定面板，按「在此網站啟用」。這會要求 Chrome 的選用網站權限，並只為該主機名稱註冊內容腳本；按「移除」即可撤銷權限與註冊。

## 開發說明

### 本機安裝與使用

1. 將專案資料夾（內含 `manifest.json`、`popup.html`、`popup.js`、`content.js`、`styles.css` 與 `icons/`）放在本機，確認 `manifest.json` 位於資料夾根目錄。
2. 在 Chrome 開啟 `chrome://extensions`，啟用右上角的「開發人員模式」。
3. 按「載入未封裝項目」，選取包含 `manifest.json` 的資料夾。
4. 開啟任一預設支援的網站（例如新聞或 `gov.tw` 頁面）；若頁面原本已開啟，請重新整理。其他網站請依上節手動啟用。
5. 修改程式後，回到 `chrome://extensions` 按擴充功能上的重新載入圖示，並重新整理目標網頁。

### 權限與資料處理

| 權限                        | 用途                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `storage`                   | 儲存是否啟用、預設與卡片尺度選擇、尺度基準及自訂尺度。內容腳本只讀取這幾個鍵。       |
| `activeTab`                 | 開啟設定面板時，取得目前分頁的網址，以便顯示「在此網站啟用」。                       |
| `scripting`                 | 使用者手動啟用某網站時，註冊該網站的內容腳本，並立即套用到目前分頁。                 |
| `optional_host_permissions` | 不會在安裝時授予。僅在使用者按下「在此網站啟用」時，針對單一主機名稱向 Chrome 要求。 |
| `content_scripts.matches`   | 只涵蓋政府與主要新聞網站（見上節），不再涵蓋所有 HTTP／HTTPS 網頁。                  |

頁面文字只在瀏覽器中處理；本專案沒有資料收集伺服器、背景腳本或外部網路請求。使用者點擊官方資料連結時才會開啟新分頁。換算常數內建於 `content.js`；使用者設定使用 Chrome 本機儲存空間。

### 打包

從專案根目錄執行以下命令，ZIP 內容會直接以 `manifest.json` 為根目錄；`tests/` 與 `README.md` 不需要放進套件：

```sh
zip -r noeat-nodrink.zip manifest.json popup.html popup.js content.js styles.css icons
```

上傳前可用 `unzip -l noeat-nodrink.zip` 確認檔案清單與目錄結構。不要將原始碼外的測試資料、憑證或無關檔案放進套件。

### Chrome 線上應用程式商店上架流程

1. **完成上架準備**
   - 檢查 `manifest.json` 的名稱、描述與版本。每次更新都要提高 `version`；上傳後若要修正套件資訊，需更新版本並重新上傳。
   - 依實際資料處理方式撰寫隱私權政策及商店資料使用聲明。說明本擴充功能在本機讀取網頁文字與儲存使用者設定，不應宣稱未實際實作的功能。

2. **註冊開發者並建立 ZIP**
   - 前往 [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole)，使用 Google 帳戶註冊開發者帳戶、同意開發者條款並完成一次性註冊費付款。
   - 以本 README「打包」章節的命令建立 ZIP，確認 ZIP 根目錄直接包含 Manifest 與擴充功能檔案。

3. **上傳並完成商店資訊**
   - 在 Developer Dashboard 選擇 **Add new item**，上傳 ZIP。
   - 填寫商店名稱、詳細說明、語言、分類、圖示與螢幕截圖；設定發佈地區與可見度。
   - 在 **Privacy practices** 說明單一用途、`storage`、`activeTab`、`scripting` 權限用途、選用網站權限（僅在使用者逐站手動啟用時才要求）與預設支援網站的必要性、遠端程式碼使用情況，以及資料收集與使用方式。。
   - 檢查所有欄位與 ZIP 後按 **Submit for review** 送審。可選擇審核完成後自動發佈，或延後手動發佈；延後發佈的已審核版本依商店說明須在 30 天內發佈，否則會退回草稿。

## 參考資料

- [Chrome Web Store 發佈說明](https://developer.chrome.com/docs/webstore/publish)
- [開發者註冊說明](https://developer.chrome.com/docs/webstore/register)
- [上架準備清單](https://developer.chrome.com/docs/webstore/prepare)
- [商店資訊說明](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
- [隱私權實務說明](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
