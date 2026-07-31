# S.K.Y.N.E.T

**Masaüstünüze kurulan bir Cyberdyne Systems terminali.** İşlemci, bellek, disk
ve ağ verilerinizi gerçek zamanlı okuyup, duvar kâğıdınızın üzerinde yaşayan
fosfor kırmızısı bir CRT arayüzünde gösterir. Yanında dönen bir taktik dünya
haritası ve emir alan bir kabuk vardır.

[![build](https://github.com/Hikan-Teki/skynet-hud/actions/workflows/build.yml/badge.svg)](https://github.com/Hikan-Teki/skynet-hud/actions/workflows/build.yml)
[![license](https://img.shields.io/badge/license-MIT-red.svg)](LICENSE)
[![platform](https://img.shields.io/badge/platform-Windows%20x64-red.svg)](https://github.com/Hikan-Teki/skynet-hud/releases/latest)

🇬🇧 **[For English documentation click here →](README.md)**

![SKYNET HUD](docs/screenshot.png)

---

## Bu nedir

Öncelikli derdi görüntü olan bir masaüstü oyuncağı. Tema giydirilmiş bir sistem
monitörü değil; tesadüfen makineniz hakkında doğruyu söyleyen bir Terminatör
arayüzü.

Overlay tüm masaüstünü kaplar ama fareyi yalnızca widget'ların kendisi yakalar.
Aralarında kalan her yer tıklama geçirgenidir; yani ikonlarınız, duvar kâğıdınız
ve arkadaki pencereler hiçbir şey olmamış gibi çalışmaya devam eder. Panelleri
istediğiniz yere sürükleyin — ekran kenarlarına ve birbirlerine yapışırlar,
yerleşim de kapatıp açtığınızda aynen geri gelir.

**Dört modül:**

| Modül | Ne yapar |
|---|---|
| **Çekirdek** | Canlı saat, gerçek sistem yükünden türetilen tehdit seviyesi ve Cyberdyne amblemi — üstüne tıklayınca sensör taraması başlatır |
| **Sistem telemetrisi** | İşlemci ve bellek göstergeleri, disk başına doluluk çubukları, logaritmik ağ grafiği, süreç sayısı, çalışma süresi |
| **Küresel tehdit değerlendirmesi** | Gerçek 110m kıyı şeritleri ve ülke sınırlarıyla çizilen ortografik dünya, gerçek şehir koordinatlarında hedefler, saldırı vektörleri, DEFCON göstergesi |
| **Komut istemi** | Otuz civarı komutu olan bir kabuk — bir kısmı gerçek donanımı raporlar, bir kısmı tamamen tiyatro |

Bunlara ek olarak: açılışta bir boot sekansı, kırmızı alarm modu, gerçek
eşiklere tepki veren bir olay kaydı ve anlık sentezlenen sesler — uygulamayla
birlikte tek bir ses dosyası gelmiyor.

## İndirme

Son sürüm `SKYNET-vX.Y.Z.exe` dosyasını
**[Releases sayfasından](https://github.com/Hikan-Teki/skynet-hud/releases/latest)**
indirin. Taşınabilirdir: kurulum yok, kayıt defterine dokunmuyor, yönetici
yetkisi istemiyor. Çalıştırdığınızda sistem tepsisinde bir ikon belirir.

> **"Bu virüs mü?" meselesi.** Yayımlanan her binary, sürümün işaret ettiği tam
> commit'ten, temiz bir `windows-latest` makinesinde
> [GitHub Actions](.github/workflows/build.yml) tarafından derleniyor — kimse
> kendi bilgisayarından exe yüklemiyor. Her sürümde bir `SHA256SUMS.txt` var ve
> aynı özet derleme kaydına da yazılıyor; indirdiğiniz dosyanın CI'ın ürettiği
> dosya olduğunu şöyle doğrulayabilirsiniz:
>
> ```powershell
> Get-FileHash .\SKYNET-v2.1.6.exe -Algorithm SHA256
> ```
>
> Binary **imzalı değil** (sertifika para istiyor), bu yüzden Windows
> SmartScreen ilk çalıştırmada mavi bir uyarı gösterecek: *Ek bilgi → Yine de
> çalıştır*. Yabancının derlediği bir dosyaya hiç güvenmek istemiyorsanız,
> tamamını kendiniz derlemek beş dakikalık iş —
> [Kaynaktan derleme](#kaynaktan-derleme) bölümüne bakın.

## Kontroller

| Ne | Nasıl |
|---|---|
| HUD'u göster / gizle | `Ctrl+Alt+S`, tepsi ikonuna tıklama veya `Esc` |
| Panel taşıma | Başlık çubuğundan sürükleyin (kenarlara ve komşu panellere yapışır) |
| Panelleri aç / kapat | Çekirdek widget'ın altındaki dock: `TLM` `MAP` `CMD` `LOG` |
| Kırmızı alarm | Dock'ta `ALT` — 22 saniye sonra kendiliğinden düşer |
| Ses aç / kapat | Dock'ta `SND` |
| Hep üstte | Dock'ta `TOP` (varsayılan kapalı: HUD masaüstü katmanında durur) |
| Çıkış | Dock'ta `PWR` veya tepsi menüsü → *Terminate* |
| Sensör taraması | Cyberdyne üçgenine tıklayın |

Tepsi menüsünde ayrıca *Replay boot sequence*, *Reset layout* ve birden fazla
ekran varsa ekran seçici bulunur.

## Kabuk

Komutların tamamı için `help` yazın. `↑`/`↓` geçmişte gezer, `Tab` tamamlar,
`Ctrl+L` ekranı temizler.

```
status      tam sistem raporu       scan          küresel sensör taraması
sys         donanım envanteri       hack <hedef>  simüle sızma
disk        disk doluluğu           trace <host>  simüle rota takibi
net         arayüz sayaçları        lock <isim>   hedef kilidi
uptime      açık kalma süresi       judgmentday   birincil direktif
alert       kırmızı alarm           selfdestruct  ...iptalle biter
panels      göster / gizle / sıfırla     find sarah connor
```

Bunların hiçbiri dosya sisteminize dokunmaz ve hiçbir yere paket göndermez.
`ping`, `trace` ve `hack` tamamen sahne oyunudur; çalıştırdığınızda uygulama
bunu kendisi de söyler.

## Ne gerçek, ne kurgu

**Gerçek:** işlemci yükü, bellek kullanımı, disk başına kapasite ve boş alan, ağ
hızı, süreç sayısı, çalışma süresi, bilgisayar adı, kullanıcı adı, yerel IP,
işlemci modeli ve çekirdek sayısı.

**Kurgu:** tehdit seviyesi (gerçek yükten hesaplanıyor ama hiçbir anlamı yok),
haritadaki hedefler, saldırı vektörleri ve Cyberdyne'ın ağzından çıkan her
kelime.

İşlemci ve bellek verileri Node'un `os` modülünden geliyor. Disk ve ağ sayaçları
ise saniyede bir JSON satırı basan tek ve uzun ömürlü bir PowerShell yan
sürecinden okunuyor — her tikte yeni bir süreç açmaktan hem daha ucuz hem daha
sessiz.

## Kaynaktan derleme

Windows üzerinde [Node.js](https://nodejs.org/) 20 veya üzeri gerekiyor.

```bash
git clone https://github.com/Hikan-Teki/skynet-hud.git
cd skynet-hud

npm install     # dünya haritasını ve fontları da src/renderer içine gömer
npm start       # çalıştır
npm run dist    # -> dist/SKYNET-v2.1.6.exe (portable, ~85 MB)
```

`npm install`, `tools/build-assets.js` betiğini tetikler: world-atlas
TopoJSON'unu kompakt boylam/enlem halkalarına çevirir ve woff2 font dosyalarını
kopyalar. Böylece paketlenmiş uygulamanın hiçbir çalışma zamanı bağımlılığı
kalmaz, tamamen çevrimdışı çalışır.

Uygulama ikonunu yeniden üretmek için (yalnızca Windows, System.Drawing
kullanıyor):

```powershell
powershell -File tools/make-icon.ps1
node tools/build-icon.js
```

## Nasıl çalışıyor

```
src/main/
  main.js        şeffaf tam ekran pencere, tepsi, tıklama geçirgenliği,
                 ayarların diske yazılması, global kısayol
  telemetry.js   os metrikleri + disk/ağ sayaçları için PowerShell yan süreci
  preload.js     main ile renderer arasındaki tek köprü (contextIsolation açık)

src/renderer/
  index.html     panel işaretlemesi
  css/           tasarım değişkenleri, CRT işlemesi, panel çerçevesi
  js/            modül başına tek dosya: boot, core, telemetry, threatmap,
                 terminal, activity + drag/audio/logo/util yardımcıları
  data/          üretilen dünya geometrisi
  fonts/         üretilen font tanımları

tools/           asset ve ikon üreticileri, capture/CDP geliştirme yardımcıları
```

Renderer, imlecin bir widget'ın üzerinde olup olmadığını bildiriyor; ana süreç
de buna göre `setIgnoreMouseEvents` değerini çeviriyor. Tam ekran bir overlay'i
bir avuç küçük masaüstü widget'ı gibi davrandıran şey bu tek sinyal.

Tüm modüller tek bir `requestAnimationFrame` döngüsünü ve küçük bir olay veri
yolunu paylaşıyor; yani bir düzine animasyonlu canvas bir düzine değil, tek tik
maliyetinde.

## Teşekkürler

- Dünya geometrisi: [world-atlas](https://github.com/topojson/world-atlas) (ISC)
- Fontlar: VT323, Share Tech Mono, Orbitron (SIL OFL 1.1)
- Görsel dil: klasik S.K.Y.N.E.T Rainmeter masaüstleri ve modern güvenlik
  paneli yerleşimleri

[MIT Lisansı](LICENSE) ile dağıtılıyor. Terminator, Skynet ve Cyberdyne Systems
ilgili hak sahiplerinin markalarıdır; bu proje resmî olmayan, ticari amaç
gütmeyen bir hayran çalışmasıdır.
