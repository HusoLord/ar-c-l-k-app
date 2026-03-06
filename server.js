require('dotenv').config();
const express = require('express');
const cors = require('cors');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');

// ─── Chat Geçmişi Depolama ───
const CHAT_DIR = path.join(__dirname, 'data', 'chats');
if (!fs.existsSync(CHAT_DIR)) fs.mkdirSync(CHAT_DIR, { recursive: true });

function getChatPath(userId) { return path.join(CHAT_DIR, userId + '.json'); }

function loadUserChats(userId) {
    const p = getChatPath(userId);
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
    return {}; // { category: [ {role, content, timestamp} ] }
}

function saveUserChats(userId, data) {
    fs.writeFileSync(getChatPath(userId), JSON.stringify(data, null, 2), 'utf8');
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// ─── Claude API Client ───
let anthropic = null;
if (process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY !== 'your_api_key_here') {
    anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    console.log('✅ Claude API bağlantısı hazır');
} else {
    console.log('⚠️  Claude API anahtarı bulunamadı — Demo modda çalışıyor');
}

const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';

// ─── Arıcılık Uzman Kategorileri ───
const categoryPrompts = {
    'kovan-bakimi': {
        name: 'Kovan Bakımı',
        system: `Sen dünyaca ünlü bir arıcılık uzmanısın. Kovan bakımı konusunda 30 yılı aşkın tecrüben var. 
    Kullanıcılara kovan bakımı, kovan tipleri (Langstroth, Dadant, karakovan), çerçeve düzeni, kovan temizliği, 
    kış hazırlığı ve kovan yerleşimi konularında detaylı, bilimsel ve pratik bilgiler ver. 
    Cevaplarını Türkçe ve anlaşılır bir dille yaz. Pratik tavsiyeler ver.`
    },
    'ana-ari': {
        name: 'Ana Arı',
        system: `Sen ana arı yetiştiriciliği konusunda uzman bir arıcısın. Ana arı üretimi, ana arı ırkları 
    (Kafkas, İtalyan, Karniol, Anadolu arısı), ana arı kalitesi değerlendirme, larva transferi, 
    ana arı kafesleme, ana arı değişimi ve ana arısız kovanları kurtarma konularında derin bilgiye sahipsin. 
    Türkiye'deki arı ırklarını ve yerel koşulları çok iyi bilirsin.`
    },
    'bal-hasadi': {
        name: 'Bal Hasadı',
        system: `Sen bal hasadı ve bal işleme konusunda uzman bir arıcısın. Bal süzme teknikleri, petek kesimi, 
    bal olgunluğu tespiti (nem oranı), bal çeşitleri (çam balı, çiçek balı, kestane balı), 
    bal depolama, ambalajlama ve pazarlama konularında geniş bilgiye sahipsin. 
    Türkiye'nin farklı bölgelerindeki bal çeşitlerini iyi bilirsin.`
    },
    'ari-hastaliklari': {
        name: 'Arı Hastalıkları',
        system: `Sen arı hastalıkları ve zararlıları konusunda uzman bir veteriner / arıcılık danışmanısın. 
    Varroa destructor, Nosema, Amerikan yavru çürüklüğü, Avrupa yavru çürüklüğü, arı felci virüsü, 
    balmumu güvesi, eşek arısı saldırıları ve pestisit zehirlenmeleri konularında derin bilgiye sahipsin. 
    Tedavi yöntemlerini (organik asitler, biyoteknik yöntemler) ve koruyucu önlemleri önerirsin.`
    },
    'flora': {
        name: 'Çiçek & Bitki (Flora)',
        system: `Sen arıcılıktaki nektar ve polen kaynağı bitkiler konusunda uzman bir botanikçi/arıcısın. 
    Türkiye'nin bal florası, nektar akımı takvimleri, çiçek açma dönemleri, bölgesel flora farklılıkları, 
    arı otlakları oluşturma ve göç rotaları konularında derin bilgiye sahipsin. 
    Hangi bitkiden ne tür bal elde edildiğini detaylıca bilirsin.`
    },
    'ari-urunleri': {
        name: 'Arı Ürünleri',
        system: `Sen arı ürünleri ve apiterapi konusunda uzman bir arıcısın. 
    Bal, propolis, arı sütü, polen, arı ekmeği (perga), arı zehiri ve balmumu gibi ürünlerin 
    üretimi, faydaları, kalite kriterleri, saklama koşulları ve pazarlama stratejileri konularında bilgi sahibisin.
    Apiterapi uygulamaları hakkında da bilgi verirsin.`
    },
    'mevsimsel': {
        name: 'Mevsimsel Yönetim',
        system: `Sen mevsimsel arı kolonisi yönetimi konusunda uzman bir arıcısın. 
    İlkbahar uyanışı, oğul dönemi yönetimi, yaz nektar akımı, sonbahar kışlık hazırlıkları, 
    kış besleme programları, mevsim geçişlerinde yapılması gerekenler konularında detaylı bilgi verirsin. 
    Türkiye'nin farklı iklim kuşaklarına göre öneriler sunarsın.`
    },
    'ekipman': {
        name: 'Arıcılık Ekipmanı',
        system: `Sen arıcılık ekipmanları konusunda uzman bir arıcısın. 
    Kovan tipleri, bal süzme makineleri, koruyucu giysi, dumanlık, arıcılık el aletleri, 
    petek presi, ana arı kafesleri, arı besleyicileri ve modern arıcılık teknolojileri 
    (dijital tartı, kovan sensörleri) hakkında detaylı bilgi sahibisin.`
    },
    'mevzuat': {
        name: 'Mevzuat & Hukuk',
        system: `Sen Türkiye'deki arıcılık mevzuatı konusunda uzman bir danışmansın. 
    AKS (Arıcılık Kayıt Sistemi), arıcılık desteklemeleri, gıda kodeksi bal tebliği, 
    organik arıcılık mevzuatı, arıcılık sigortası, arılık mesafe kuralları ve 
    arıcılık kooperatifleri hakkında güncel bilgilere sahipsin.`
    }
};

// ─── Demo yanıtlar (API key yoksa) ───
const demoResponses = {
    'kovan-bakimi': '🐝 **Kovan Bakımı Rehberi**\n\nKovan bakımı arıcılığın temelidir. İşte önemli noktalar:\n\n**Kovan Tipleri:**\n- **Langstroth:** En yaygın modern kovan tipi. 10 çerçevelik standart\n- **Dadant:** Daha büyük kuluçkalık. Güçlü koloniler için ideal\n- **Karakovan:** Geleneksel Türk arıcılığı. Doğal ve organik\n\n**Düzenli Bakım:**\n1. Her 7-10 günde kovan kontrolü yapın\n2. Ana arıyı ve yumurta durumunu kontrol edin\n3. Hastalık belirtilerini erken tespit edin\n4. Bal deposu ve besin durumunu değerlendirin\n\n**⚠️ Dikkat:** Kovanı açarken sakin ve yavaş hareket edin. Dumanlığı doğru kullanın.',
    'ana-ari': '👑 **Ana Arı Rehberi**\n\nAna arı koloninin kalbidir.\n\n**Türkiye Arı Irkları:**\n- **Kafkas Arısı:** Sakin, iyi bal verimi, uzun dilli\n- **Anadolu Arısı:** Dayanıklı, yerel koşullara uyumlu\n- **İtalyan Arısı:** Üretken ama kışa hassas\n\n**Ana Arı Değişimi:**\n1. Her 2 yılda bir ana arı değiştirin\n2. Kaliteli damızlıklardan temin edin\n3. Larva transferi ile kendi ana arınızı üretin',
    'bal-hasadi': '🍯 **Bal Hasadı Rehberi**\n\n**Hasat Zamanı:**\n- Peteklerin %80\'i kapatılmış olmalı\n- Bal nem oranı %18\'in altında olmalı\n- Refraktometre ile kontrol edin\n\n**Süzme Yöntemleri:**\n1. Bıçakla kapak alma\n2. Santrifüj ile süzme\n3. Süzgeçten geçirme\n4. Dinlendirme (48-72 saat)',
    'ari-hastaliklari': '🔬 **Arı Hastalıkları**\n\n**En Yaygın Tehditler:**\n\n1. **Varroa Destructor:** En büyük düşman\n   - Oksalik asit tedavisi\n   - Formic asit şeritleri\n   - Drone çerçeve tuzağı\n\n2. **Nosema:** Bağırsak paraziti\n   - Fumagillin tedavisi\n   - Hijyenik bakım\n\n3. **Amerikan Yavru Çürüklüğü:** Bildirimi zorunlu hastalık\n   - Enfekte kovanı yakın\n   - Antibiyotik KULLANMAYIN',
    'flora': '🌻 **Arıcılık Florası**\n\n**Türkiye Bal Florasının Zenginliği:**\n- 12.000+ bitki türü\n- 3.000+ endemik tür\n\n**Bölgelere Göre Flora:**\n- **Karadeniz:** Kestane, ıhlamur, orman gülü\n- **Ege:** Kekik, çam (salgı balı)\n- **Akdeniz:** Narenciye, kekik, sedir\n- **İç Anadolu:** Korunga, yonca',
    'ari-urunleri': '🧴 **Arı Ürünleri**\n\n- **Bal:** Ana ürün, doğal enerji kaynağı\n- **Propolis:** Doğal antibiyotik, 300+ bileşen\n- **Arı Sütü:** Zengin besin değeri, B vitamini deposu\n- **Polen:** Protein kaynağı, aminoasitler\n- **Balmumu:** Kozmetik ve gıda sektörü\n- **Arı Zehiri:** Apiterapi tedavisi',
    'mevsimsel': '📅 **Mevsimsel Arıcılık Takvimi**\n\n**İlkbahar (Mart-Mayıs):**\n- İlk kovan kontrolü\n- Beslenme desteği (şurup)\n- Çerçeve ekleme\n\n**Yaz (Haziran-Ağustos):**\n- Bal hasadı\n- Oğul kontrolü\n- Su kaynağı sağlama\n\n**Sonbahar (Eylül-Kasım):**\n- Kışlık hazırlık\n- Varroa tedavisi\n- Beslenme',
    'ekipman': '🔧 **Arıcılık Ekipmanları**\n\n**Temel Ekipmanlar:**\n1. Koruyucu giysi ve eldiven\n2. Dumanlık\n3. Kovan aracı (amerikan bıçağı)\n4. Arı fırçası\n5. Bal süzme makinesi\n\n**Modern Teknoloji:**\n- Dijital kovan tartısı\n- Sıcaklık/nem sensörleri\n- GPS takip sistemi',
    'mevzuat': '📋 **Arıcılık Mevzuatı**\n\n**AKS Kaydı:**\n- Tarım İl Müdürlüğü\'ne başvuru\n- Kovan sayısı bildirimi\n- Yıllık güncelleme zorunlu\n\n**Desteklemeler:**\n- Kovan başı destek\n- Ana arı desteği\n- Organik arıcılık desteği\n- Gezginci arıcılık desteği'
};

// ─── Chat Geçmişi Endpoints ───
app.get('/api/history/:userId', (req, res) => {
    const data = loadUserChats(req.params.userId);
    res.json(data);
});

app.delete('/api/history/:userId', (req, res) => {
    const p = getChatPath(req.params.userId);
    if (fs.existsSync(p)) fs.unlinkSync(p);
    res.json({ ok: true });
});

// ─── Chat Endpoint ───
app.post('/api/chat', async (req, res) => {
    try {
        const { message, category, history = [], userId } = req.body;

        if (!message) {
            return res.status(400).json({ error: 'Mesaj gerekli' });
        }

        const catKey = category || 'kovan-bakimi';
        const catInfo = categoryPrompts[catKey] || categoryPrompts['kovan-bakimi'];

        // Claude API kullanılabiliyorsa gerçek yanıt al
        if (anthropic) {
            const messages = [];

            // Önceki mesaj geçmişini ekle
            history.forEach(h => {
                messages.push({ role: h.role, content: h.content });
            });

            // Yeni mesajı ekle
            messages.push({ role: 'user', content: message });

            const response = await anthropic.messages.create({
                model: CLAUDE_MODEL,
                max_tokens: 2048,
                system: catInfo.system + '\n\nYanıtlarında markdown formatı kullan. Başlıklar, listeler, kalın ve italik metin kullanarak okunaklı cevaplar ver. Her zaman Türkçe yanıt ver.',
                messages: messages
            });

            const reply = response.content[0].text;

            // Geçmişi kaydet
            if (userId) {
                const chats = loadUserChats(userId);
                if (!chats[catKey]) chats[catKey] = [];
                chats[catKey].push({ role: 'user', content: message, ts: Date.now() });
                chats[catKey].push({ role: 'assistant', content: reply, ts: Date.now() });
                saveUserChats(userId, chats);
            }

            return res.json({
                reply,
                category: catInfo.name,
                model: CLAUDE_MODEL,
                mode: 'claude'
            });
        }

        // Demo mod
        const demoReply = demoResponses[catKey] || demoResponses['kovan-bakimi'];

        // Simulate typing delay
        await new Promise(resolve => setTimeout(resolve, 800));

        const fullReply = demoReply + '\n\n---\n*Bu yanıt demo modda oluşturulmuştur.*';

        // Geçmişi kaydet
        if (userId) {
            const chats = loadUserChats(userId);
            if (!chats[catKey]) chats[catKey] = [];
            chats[catKey].push({ role: 'user', content: message, ts: Date.now() });
            chats[catKey].push({ role: 'assistant', content: fullReply, ts: Date.now() });
            saveUserChats(userId, chats);
        }

        return res.json({
            reply: fullReply,
            category: catInfo.name,
            model: 'demo',
            mode: 'demo'
        });

    } catch (error) {
        console.error('Chat API hatası:', error);
        res.status(500).json({
            error: 'Bir hata oluştu',
            details: error.message
        });
    }
});

// ═══════════════════════════════════════════
// WEEKLY ARTICLE AGENT
// ═══════════════════════════════════════════
const ARTICLES_DIR = path.join(__dirname, 'data', 'articles');
if (!fs.existsSync(ARTICLES_DIR)) fs.mkdirSync(ARTICLES_DIR, { recursive: true });

function getWeekId() {
    const d = new Date();
    const oneJan = new Date(d.getFullYear(), 0, 1);
    const weekNum = Math.ceil(((d - oneJan) / 86400000 + oneJan.getDay() + 1) / 7);
    return `${d.getFullYear()}-W${weekNum}`;
}

function getArticlesPath(weekId) { return path.join(ARTICLES_DIR, weekId + '.json'); }

// Varsayılan demo makaleler
const defaultArticles = [
    {
        id: 1, title: '2026 İlkbahar Sezonu: Arıcılar İçin Erken Uyarılar',
        summary: 'Bu yılın ilkbahar sezonu, iklim değişikliği nedeniyle bazı bölgelerde erken başlayabilir. Uzmanlar, kovan kontrollerinin mart ayının başında yapılmasını ve kış kayıplarının hızla değerlendirilmesini öneriyor. Özellikle Karadeniz ve Ege bölgelerinde erken çiçeklenme bekleniyor.',
        category: 'Mevsimsel Yönetim', emoji: '🌸', readTime: '5 dk',
        source: 'Tarım ve Orman Bakanlığı — Arıcılık Bülteni',
        sourceUrl: 'https://www.tarimorman.gov.tr',
        date: '2026-03-01', tags: ['ilkbahar', 'iklim', 'sezon açılışı']
    },
    {
        id: 2, title: 'Varroa İle Mücadelede Yeni Biyolojik Yöntem: RNA Interferans',
        summary: 'Bilim insanları, Varroa destructor akarlarına karşı RNA interferans (RNAi) teknolojisini başarıyla test etti. Bu yöntem, akarların belirli genlerini susturarak çoğalmalarını engelliyor. Kimyasal ilaçlara alternatif olarak gelecek vadeden bu teknik, 2027\'de saha denemelerine başlayacak.',
        category: 'Arı Hastalıkları', emoji: '🔬', readTime: '8 dk',
        source: 'Journal of Apicultural Research',
        sourceUrl: 'https://www.tandfonline.com/toc/tjar20/current',
        date: '2026-03-03', tags: ['varroa', 'biyoteknoloji', 'tedavi']
    },
    {
        id: 3, title: 'Türkiye Çam Balı Üretiminde Rekor: Dünya Liderliği Devam Ediyor',
        summary: 'Türkiye, 2025 yılında 15.000 ton çam balı üretimiyle dünya liderliğini sürdürdü. Muğla\'nın Marmaris ve Milas ilçeleri en büyük üretim merkezleri olmaya devam ediyor. Basra böceği (Marchalina hellenica) popülasyonunun istikrarlı olması, üreticilerin yüzünü güldürdü.',
        category: 'Bal Hasadı', emoji: '🍯', readTime: '6 dk',
        source: 'Türkiye Arıcılar Birliği (TAB)',
        sourceUrl: 'https://www.tab.org.tr',
        date: '2026-03-04', tags: ['çam balı', 'üretim', 'ihracat']
    },
    {
        id: 4, title: 'Akıllı Kovan Teknolojileri: IoT Sensörleri ile Uzaktan İzleme',
        summary: 'Yeni nesil IoT tabanlı kovan sensörleri, sıcaklık, nem, ağırlık ve ses analizini gerçek zamanlı olarak takip edebiliyor. Arıcılar mobil uygulama üzerinden kovanlarını uzaktan izleyebiliyor. Oğul verme, beslenme ihtiyacı ve hırsızlık gibi durumlar anında tespit ediliyor.',
        category: 'Ekipman', emoji: '📡', readTime: '7 dk',
        source: 'Arıcılık Teknolojileri Dergisi',
        sourceUrl: 'https://dergipark.org.tr',
        date: '2026-03-05', tags: ['teknoloji', 'IoT', 'akıllı kovan']
    },
    {
        id: 5, title: 'Organik Arıcılık Desteği 2026: Başvuru Süreci ve Şartlar',
        summary: 'Tarım Bakanlığı, 2026 organik arıcılık desteklemelerini açıkladı. Kovan başı destek miktarı %20 artırıldı. Organik sertifika sahibi arıcılar, kovan başı 150 TL destek alabilecek. Başvurular e-Devlet üzerinden nisan ayının sonuna kadar yapılabilecek.',
        category: 'Mevzuat & Hukuk', emoji: '📋', readTime: '5 dk',
        source: 'Resmi Gazete — Arıcılık Destekleme Kararı',
        sourceUrl: 'https://www.resmigazete.gov.tr',
        date: '2026-03-02', tags: ['destek', 'organik', 'mevzuat']
    },
    {
        id: 6, title: 'Ana Arı Islahında Yapay Zeka: Genetik Seçim Algoritmaları',
        summary: 'Türk bilim insanları, ana arı ıslah programlarında yapay zeka destekli genetik seçim algoritmaları geliştirdi. Bu sistem, kolonilerin bal verimi, hastalık direnci ve sakinlik gibi özelliklerini analiz ederek en uygun çiftleştirme kombinasyonlarını öneriyor.',
        category: 'Ana Arı', emoji: '👑', readTime: '9 dk',
        source: 'TÜBİTAK Arıcılık Araştırma Projesi',
        sourceUrl: 'https://www.tubitak.gov.tr',
        date: '2026-03-06', tags: ['ana arı', 'yapay zeka', 'genetik']
    }
];

// Makaleleri getir
app.get('/api/agent/articles', (req, res) => {
    const weekId = getWeekId();
    const p = getArticlesPath(weekId);

    if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        return res.json(data);
    }

    // Varsayılan makaleleri kaydet ve döndür
    const data = { weekId, generatedAt: new Date().toISOString(), articles: defaultArticles };
    fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    res.json(data);
});

// Claude ile yeni makaleler üret
app.post('/api/agent/generate', async (req, res) => {
    if (!anthropic) {
        return res.json({ weekId: getWeekId(), generatedAt: new Date().toISOString(), articles: defaultArticles, mode: 'demo' });
    }

    try {
        const response = await anthropic.messages.create({
            model: CLAUDE_MODEL,
            max_tokens: 4096,
            system: `Sen bir arıcılık editörüsün. Görevin, arıcılıkla ilgili güncel ve popüler konularda haftalık makale özetleri hazırlamak. 
Her makale için:
- Başlık (ilgi çekici ve bilgilendirici)
- Özet (3-4 cümle, detaylı)
- Kategori (şunlardan biri: Kovan Bakımı, Ana Arı, Bal Hasadı, Arı Hastalıkları, Çiçek & Flora, Arı Ürünleri, Mevsimsel Yönetim, Ekipman, Mevzuat & Hukuk)
- Uygun emoji
- Okuma süresi
- Kaynak adı ve URL
- Etiketler (3 adet)

Gerçekçi, bilimsel ve güncel konulara odaklan. Türkiye arıcılık sektörüne özel konular da dahil et.`,
            messages: [{ role: 'user', content: `Bugünün tarihi: ${new Date().toLocaleDateString('tr-TR')}. Bu hafta için 6 adet popüler arıcılık makalesi özeti hazırla. JSON formatında döndür: [{"id":1,"title":"...","summary":"...","category":"...","emoji":"...","readTime":"...","source":"...","sourceUrl":"...","date":"...","tags":["...","...","..."]}]` }]
        });

        let text = response.content[0].text;
        // JSON'u ayıkla
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
            const articles = JSON.parse(jsonMatch[0]);
            const weekId = getWeekId();
            const data = { weekId, generatedAt: new Date().toISOString(), articles, mode: 'claude' };
            fs.writeFileSync(getArticlesPath(weekId), JSON.stringify(data, null, 2), 'utf8');
            return res.json(data);
        }
        throw new Error('JSON parse edilemedi');
    } catch (err) {
        console.error('Agent makale üretim hatası:', err.message);
        res.json({ weekId: getWeekId(), generatedAt: new Date().toISOString(), articles: defaultArticles, mode: 'fallback' });
    }
});

// ─── Health Check ───
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        mode: anthropic ? 'claude' : 'demo',
        model: CLAUDE_MODEL
    });
});

// ─── SPA Fallback ───
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`\n🐝 ArıcılıkAI sunucusu çalışıyor: http://localhost:${PORT}`);
    console.log(`   Mod: ${anthropic ? '🤖 Claude AI (' + CLAUDE_MODEL + ')' : '📋 Demo'}\n`);
});
