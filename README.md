<p align="center"><img src="art/app-icon.png" width="78" alt="Vevila"></p>
<h1 align="center">Vevila</h1>
<p align="center">Windows ve Linux için dosya ve video indirme yöneticisi</p>
<p align="center"><a href="#kurulum">Kurulum</a> · <a href="#tarayıcı-eklentisi">Tarayıcı eklentisi</a> · <a href="#geliştirme">Geliştirme</a> · <a href="#projenin-kökeni">Projenin kökeni</a></p>

![Vevila'da güncel indirmeler ve geçmiş](assets/vevila.png)

## Projenin kökeni

Vevila, [@saiv0n](https://github.com/saiv0n) tarafından geliştirilen [Trawl 1.2.1](https://github.com/saiv0n/trawl/tree/v1.2.1) üzerine kurulu bağımsız bir uyarlamadır. İndirme motoru ve özgün uygulama için **@saiv0n**’a teşekkürler. Vevila sürümünün arayüzü, tarayıcı eklentisi ve kişiselleştirme seçenekleri [@AlperXDD](https://github.com/AlperXDD) tarafından güncellenmiştir.

Bu depo özgün projenin resmî güncelleme kanalı değildir. Özgün kodun yeniden dağıtım koşulları henüz doğrulanmadı.

## Vevila’da neler değişti?

- Son 72 saatte tamamlanan dosyalar en üstte yer alır. Daha eski indirmeleri tek tıkla açabilir veya tüm geçmişi **Ctrl+F** ile arayabilirsin.
- İndirme sırası ve tamamlanan dosyalar aynı sade listeyi kullanır. Ayrıntılarda bağlantının veya konumun üzerinde durarak tam adresi görebilirsin.
- Pencerenin üst çubuğundan yan menüyü gizleyebilir, önceki görünüme dönebilir ve ayarları açabilirsin.
- **Ayarlar → Görünüm** altında renk paletinden seçim yapabilir veya HEX kodu girebilirsin. Hareketleri azaltmak için gelişmiş seçeneklerdeki animasyon ayarını kullan.
- Arayüz Google Sans Flex, bağlantı ve dosya yolları Google Sans Code kullanır.

![Örnek kayıtlarla Vevila arayüz turu](assets/vevila-demo.gif)

[14 saniyelik arayüz turunu MP4 olarak indir](assets/vevila-demo.mp4)

## Kurulum

Windows paketini bir klasöre çıkar. Önceki sürümü sistem tepsisinden kapat ve **Vevila.exe** dosyasını çalıştır. Tarayıcı bağlantısının çalışması için uygulamayı kullanacağın klasörden aç.

Yeni indirmeler varsayılan olarak `Downloads/Vevila` klasörüne kaydedilir. Önceden indirdiğin dosyalar mevcut yerlerinde kalır. Windows ayarları `%APPDATA%\Vevila`, Linux ayarları `$XDG_DATA_HOME/Vevila` veya `~/.local/share/Vevila` altında tutulur. Taşınabilir kullanım için ilk açılıştan önce uygulamanın yanına uzantısız, boş bir `portable` dosyası koy.

## Tarayıcı eklentisi

Üst çubukta dişlinin yanındaki **Oto. yakala** anahtarı, tarayıcı indirmelerini Vevila’ya otomatik aktarmayı açar veya kapatır. Kapalıyken eklentiden elle indirmeye devam edebilirsin.

1. Chrome’da `chrome://extensions` veya Edge’de `edge://extensions` sayfasını aç.
2. Geliştirici modunu aç. **Paketlenmemiş öğe yükle** ile paketin içindeki `extension` klasörünü seç. Eski eklentiyi kullanıyorsan güncel sürümü yeniden yükle.
3. Video sayfasını yenile ve videoyu oynat. Eklentiyi açıp algılanan kaynaklardan birini seç veya bağlantıyı elle gir.
4. Video ya da ses seçeneğini ve kaliteyi belirle. Uygun doğrudan bağlantılarda tarayıcıya kaydetme seçeneğini de kullanabilirsin.

Turuncu **İndir** düğmesi küçük ve mini oynatıcılarda gizlenir. Normal boyuttaki oynatıcılarda site denetimlerini kapatmayan bir alan arar. Düğme görünmüyorsa tarayıcı araç çubuğundaki Vevila simgesini kullanabilirsin.

Video kartındaki **Önizle** düğmesi MP4 ve desteklenen HLS kaynaklarını 8 saniye sessiz oynatır. Başka bir önizlemeye geçtiğinde veya pencereyi kapattığında oynatma durur. Bazı siteler videonun ayrı bir oynatıcıda açılmasına izin vermeyebilir.

Manuel indirmede süre sınırı veya abonelik yoktur. DRM korumalı içerikler desteklenmez. Yalnızca indirme iznin olan içerikleri kullan.

## Geliştirme

Rust stable ve Node.js kullanılır. Linux’ta Fontconfig ve xkbcommon geliştirme paketleri gerekir.

```sh
cargo build --locked --manifest-path src-tauri/Cargo.toml --bin vevila
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
node --test scripts/manual.test.mjs
npm run ext:build
```

Windows Skia paketinde bellek kullanımını azaltmak için varsayılan olarak Skia’nın CPU çizimi kullanılır. Ekran kartıyla çizim için uygulamayı `SLINT_BACKEND=winit-skia` ortam değişkeniyle başlatabilirsin. `Vevila.exe --check-renderer` profilini açmadan örnek pencereyi dokuz saniye gösterir.

Windows debug çıktısı `src-tauri/target/debug/vevila.exe` dosyasıdır. Skia derlemesi için GitHub Actions üzerinden **Vevila Windows Skia** iş akışı elle çalıştırılır.

### Bileşenler

HLS önizlemesinde [hls.js 1.7.5](https://www.npmjs.com/package/hls.js/v/1.7.5) kullanılır. Yerel oynatıcı dosyası npm paketindeki `dist/hls.light.min.js` dosyasıdır. [Lisans metni](extension/LICENSE-hls.js.txt) eklentiye dahildir.

Arayüz [Slint](https://slint.dev/), medya işlemleri [yt-dlp](https://github.com/yt-dlp/yt-dlp) ve [FFmpeg](https://ffmpeg.org/) kullanır. [Google Sans Flex](src-tauri/ui/fonts/OFL-GoogleSansFlex.txt) ve [Google Sans Code](src-tauri/ui/fonts/OFL-GoogleSansCode.txt) SIL Open Font License kapsamındadır.
