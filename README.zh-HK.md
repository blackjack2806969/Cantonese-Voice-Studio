<div align="center">
  <img src="docs/logo-can.svg" alt="Cantonese Voice Studio CAN 標誌" width="112" height="112" />
  <h1>Cantonese Voice Studio</h1>
  <p><strong>為 Apple Silicon Mac 而設、以私隱為先嘅廣東話語音複製、多版本生成及聲調修正工具</strong></p>
  <p><a href="README.md">English</a> · <strong>繁體中文（香港）</strong></p>
  <p><a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/Cantonese-Voice-Studio-0.4.10-mac-arm64.dmg"><strong>下載 v0.4.10 DMG</strong></a> · <a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/Cantonese-Voice-Studio-0.4.10-mac-arm64.zip">ZIP</a> · <a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.10">預發佈版本說明</a> · <a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/cantonese-macos-0.4.10">v0.4.10 對應原始碼</a></p>
</div>

已喺 macOS ARM64 CI 驗證預發佈版本，實體 M1 Ultra 驗收仍待完成。 [v0.4.8 備用版本](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.8)


v0.4.10 新增：Clone 嘅 Saved Voices 側欄可以摺疊，並記住上次狀態。[展開截圖](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/clone-saved-voices-expanded.png) · [摺疊截圖](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/clone-saved-voices-collapsed.png)

## 私隱同資訊保安

配音稿、參考錄音、已儲存聲線同生成音訊都喺 Mac 本機處理，唔會上載至雲端 AI 服務。語音複製、文字轉語音、聲調修正同輸出全部喺本機完成。macOS 沙盒限制後端同音訊處理程序只用本地連線。App 亦會封鎖介面程序嘅外部網絡請求，並停用分析追蹤同雲端帳戶。只有獨立嘅模型下載程序會喺你確認後連接網絡。安裝模型權重之後，就可以完全離線工作。[離線網絡限制（英文）](https://github.com/blackjack2806969/Cantonese-Voice-Studio/blob/cantonese-macos-0.4.10/docs/cantonese-offline.md#offline-enforcement)

## 生成同修正語音

1. 喺 Apple Silicon Mac 開啟 DMG 安裝。安裝包採用 ad-hoc 簽署，尚未經 Apple 公證。
2. 開啟 **Clone**，閱讀 OmniVoice 模型條款。App 會重用原版 VoiceStudio 或 Hugging Face 快取入面兼容嘅 OmniVoice 同 Whisper 權重。你亦可以喺「設定 → 模型」選擇共用模型庫資料夾。如果缺少 OmniVoice 權重，可以下載（約 2.4 GiB）。修音工具毋須安裝模型權重。[安裝及離線模型設定（英文）](https://github.com/blackjack2806969/Cantonese-Voice-Studio/blob/cantonese-macos-0.4.10/docs/cantonese-offline.md)
3. 匯入一段約 5–15 秒、清晰而且已獲講者同意嘅參考錄音，留空逐字稿就會喺本機轉寫。你可以修改或直接輸入逐字稿。冇兼容語音辨識模型時，可以喺「設定 → 模型」下載廣東話 Whisper small（約 1 GB）。選擇廣東話，輸入配音稿（可以夾雜英文），設定語速同試聽。你可以儲存聲線下次再用。
4. 喺 **Clone** 或 **History** 選擇 **Edit Pitch**。喺波形選取音節，套用按講者音域調整嘅廣東話六聲預設（55、25、33、21、23、22），拖動 F0 音高點，或者按半音調整。可以比較修正前後、復原同輸出 WAV，原始音訊會保留。

喺 macOS，可以由 **Clone**、**History** 或音高編輯器嘅拖曳掣拖出 WAV。匯出檔案會保留喺 App 嘅 Drag Exports 資料夾。

### 多版本生成（Generate Multiple Takes）

喺 **Clone** 選擇生成 1、3 或 5 個版本（預設係 1 個）。OmniVoice 會用相同句子、聲線同設定，以唔同隨機種子逐個生成，同一批次會重用已載入嘅模型。

比較各個版本嘅發音、節奏同語氣，揀最適合嘅版本，再用廣東話修音工具微調個別音節嘅聲調。每個已完成嘅版本都可以獨立試聽、輸出 WAV 或開啟修音工具，亦會儲存到 History。即使取消生成或者之後嘅版本生成失敗，已完成嘅版本仍然保留。取消後，正在執行嘅推理可能需要一段時間先完成。

多版本生成提供更多選擇，但唔保證讀音一定更準，亦需要額外生成時間。

> [!TIP]
> 每次生成一句完整嘅廣東話句子或者一個自然短語。完整語境有助 OmniVoice 讀出自然嘅發音、節奏同語調。
>
> **建議做法：** 一次過生成「聽日朝早九點要開會，記得準時返嚟。」
>
> **避免做法：** 如果「開會」讀得唔啱，唔好淨係生成「開會」兩個字，再剪接返入原本嘅錄音。單獨生成嘅詞語，節奏同語調可能同原句唔一致。
>
> **修正方法：** 如果只係「會」字聲調唔啱，就喺修音工具選取該音節調整聲調。如果係字音本身讀錯，就重新生成成句「聽日朝早九點要開會，記得準時返嚟。」，亦可以用多版本生成功能比較結果，再揀最適合嘅版本。

## 實際介面

語音複製截圖擷取自 [v0.4.0 macOS ARM64 打包測試](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46156322338)，展示版本數量選項同已完成嘅版本。其餘四張截圖來自 [v0.3.1 打包測試](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46128615288)。

### 語音複製

[![語音複製介面，顯示 1、3、5 個版本選項同已完成嘅版本](docs/screenshots/ui-01-clone-v0.4.0.png)](docs/screenshots/ui-01-clone-v0.4.0.png)

### 廣東話修音

[![廣東話修音](docs/screenshots/ui-02-cantonese-pitch-editor.png)](docs/screenshots/ui-02-cantonese-pitch-editor.png)

<details>
<summary>已儲存聲線、歷史紀錄同設定</summary>

[![已儲存聲線](docs/screenshots/ui-03-saved-voices.png)](docs/screenshots/ui-03-saved-voices.png)

[![歷史紀錄](docs/screenshots/ui-04-history.png)](docs/screenshots/ui-04-history.png)

[![設定](docs/screenshots/ui-05-settings.png)](docs/screenshots/ui-05-settings.png)

</details>

## 原始碼、授權同鳴謝

完整應用程式原始碼同建置檔案存放喺 [`main`](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/main)。每個已發佈版本嘅對應原始碼可喺[版本原始碼索引（英文）](docs/release-source.md)查閱。 [上游功能目錄（英文）](docs/feature-catalog.md) · [貢獻指南（英文）](.github/CONTRIBUTING.md#contribution-licensing)

- Cantonese Voice Studio 係 VoiceStudio 嘅獨立衍生版本。VoiceStudio 原由 Palash Debnath、Shimul Debnath 同其他貢獻者開發。應用程式採用 AGPL-3.0-only 授權。[上游 VoiceStudio](https://github.com/debpalash/VoiceStudio) · [授權全文](LICENSE) · [版權及授權聲明](LICENSE-NOTICE.md)
- OmniVoice 程式碼採用 Apache-2.0。預訓練模型權重採用 CC BY-NC，音訊 tokenizer 另受 Higgs Audio 2 同 Meta Llama 3 條款約束。[模型卡](https://huggingface.co/k2-fsa/OmniVoice/blob/c5fdb5ccb189668d56333f77ba2629f4cd7535f4/README.md) · [Tokenizer 條款](https://huggingface.co/k2-fsa/OmniVoice/blob/c5fdb5ccb189668d56333f77ba2629f4cd7535f4/audio_tokenizer/LICENSE)
- 音高處理透過 Parselmouth 使用 Praat（GPL-3.0-or-later）。[Parselmouth](https://github.com/YannickJadoul/Parselmouth) · [第三方模型鳴謝](https://github.com/blackjack2806969/Cantonese-Voice-Studio/blob/cantonese-macos-0.4.10/docs/model-credits.md)
