# BabyBrain 2.1 • versiune locală pentru Windows 11

## Pornire
Folosește Node.js 24 sau mai nou. Extrage arhiva într-un folder propriu. Deschide „Porneste BabyBrain.cmd”. Prima instalare folosește npm și necesită internet. Dacă browserul se deschide înaintea serverului, reîncarcă pagina http://127.0.0.1:4290. Lasă fereastra serverului deschisă. Ctrl+C îl oprește. Dacă serverul este deja pornit, lansatorul deschide pagina existentă.

Comenzi din folderul proiectului
- npm ci pentru instalarea curată a dependențelor.
- npm run build pentru recompilarea interfeței React.
- npm start pentru interfață, API și programare.
- npm test pentru testele unitare. Pentru testul separat al interfeței, rulează npx playwright-core install chromium --only-shell și apoi node check.mjs cu serviciul pornit pe o copie de test. Testul creează și șterge o necesitate temporară.
- Comenzile istorice once și daemon aparțin versiunii 0.2, cu config/watchlist.json separat. Nu le porni în paralel. Lista veche era goală la actualizare.

## Utilizare
1. În Setări completează bugetul și ținta în RON/scutec dacă le cunoști. Selectează mărimea și opțional greutatea. Completează intervalele conform ambalajului. Fără interval, profilul cu greutate specificată exclude produsul. Nu utiliza recomandările comerciale pentru decizii medicale.
2. În Explorator produse adaugă linkul HTTPS direct, brandul, varianta, numărul de bucăți sau cantitatea totală în grame ori ml. Pentru transport introdu suma verificată pentru destinație și pentru un singur pachet. Zero înseamnă livrare gratuită confirmată. La schimbarea orașului costurile de livrare sunt invalidate. Scanează din nou după modificări.
3. Magazine monitorizate permite adăugarea unui domeniu românesc și a unei pagini opționale de catalog. Folosește numai pagini pentru care colectarea este permisă. Verifică termenii sursei. Motorul consultă robots.txt, refuză redirecționările și adresele nepublice, limitează dimensiunea și frecvența, reîncearcă o dată erorile de rețea sau 5xx. Blocările rămân vizibile. Nu rezolvă CAPTCHA.
4. Adaugă necesități cu un nume specific, de exemplu brandul și gama. Potrivirea folosește cuvinte și categoria. Verifică echivalența pachetelor înainte de a compara. Bugetul estimat pe rând este totalul pentru cantitatea introdusă. Oferta asociată se înmulțește cu numărul de pachete, inclusiv transportul fiecăruia.
5. În Stocuri introdu cantitatea măsurată la data indicată și consumul pe zi. Estimarea scade consumul zilnic. Pentru scutece limitează orizontul la șapte zile. Actualizează separat stocul, starea necesității și achiziția. În Buget introdu totalul efectiv plătit și, dacă ai dovadă, prețul de referință al aceleiași achiziții. Economiile realizate provin din diferența declarată. Achizițiile nu sunt automate.
6. Setări permite export și restaurare JSON. Salvează înaintea înlocuirii datelor. Copiile și SQLite sunt locale, necriptate. Protejează-le prin contul Windows. Ștergerea unui produs elimină observațiile sale. Rapoartele arhivate se șterg separat cu Șterge istoricul. Arhiva de distribuție nu conține datele personale, fișierul .env sau baza de lucru.
7. Programul verifică ora Bucureștiului la 30 de secunde. Pornirea după ora programată recuperează scanarea zilei. O scanare manuală contează pentru intervalul curent. Fără server activ, PC pornit și internet nu există colectare. Pe PC-ul configurat, BabyBrain.lnk din shell:startup lansează supervisor.js la autentificare. Scurtătura depinde de folderul original din Downloads. Nu este un serviciu de sistem. Pe alt PC poți rula node supervisor.js din folderul instalat. Creează data/stop.flag pentru oprirea supravegherii și a serverului lansat de aceasta. Pentru reluare elimină acel fișier și relansează supervisor.js.

## Ce înseamnă cifrele
- Prețurile de bază sunt preluate din Product/Offer JSON-LD în RON. Prețurile pe unitate fără transport sunt informative. Totalurile necesită costul de livrare. Disponibilitatea este cea declarată online, fără validare la checkout. Promoția declarată se citește numai din discountPercent dacă există. Un preț la sau peste media anterioară este un semnal de verificat.
- Minimul și media includ citirile înregistrate. Confirmarea scăderii cere cel puțin cinci zile anterioare distincte de stoc disponibil, ultima observație a fiecărei zile și o scădere de minimum 5% atât față de precedenta, cât și față de medie. Economiile potențiale compară totalurile pe pachet.
- Scorul necesită livrare, produs eligibil în stoc, citire la ultima scanare sub 24 h și istoricul minim. Punctaje maxime pentru preț față de medie 25, minim 10, cost unitar 15, livrare 10, stoc 10, brand 5, necesitate 10, încredere manuală 10, actualitate 5. Încrederea inițială 5/10 este neutră. Pragurile 40, 60, 75, 90 sunt experimentale. Detaliile apar în ofertă.
- Graficele se pot explora prin apăsare. Asistentul local recunoaște intenții simple. Nu folosește un model generativ. Limba și moneda preferate se salvează, interfața și calculele rămân în română și RON.

## Conectări și limite
Fișierul .env.example prezintă variabilele opționale. Pentru notificări externe autorizate creează local .env, completează fie TELEGRAM_BOT_TOKEN și TELEGRAM_CHAT_ID, fie SMTP_URL cu TLS, MAIL_FROM și MAIL_TO. Alege canalul corespunzător și repornește. Rapoartele pot conține date personale. Nu publica secretele. Telegram limitează mesajul la primele 4000 de caractere. Trimiterea externă nu a fost verificată cu acreditări reale. ChatGPT rămâne preferință fără conexiune directă autorizată. Vezi https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt.

Cele 20 de profiluri comerciale folosesc filtre URL și un extractor comun. Nu există 20 de integrări independente validate. Descoperirea examinează până la patru linkuri candidate noi pe catalog și scanare. Cataloage inițiale Ozone și Bebe Tei, ultimul restricționat. Restul necesită pagini permise sau fluxuri comerciale. Primele cinci linkuri sunt pentru Pampers Premium Care 0 și Huggies Extra Care 0. Celelalte game și categorii sunt configurabile, fără acoperire garantată. Nu există API sau flux comercial autentificat, PWA offline ori acces de pe alt dispozitiv. Aplicația ascultă exclusiv pe interfața locală.

## Structură și plan
Versiunea inițială avea un agent CLI, istoric JSON, raport text, Telegram, programare la minut și teste. Problemele identificate au inclus confuzia dintre date absente și disponibilitate, tratarea incompletă a grupurilor robots.txt, redirecționări și lipsa unei interfețe.
Etapele implementate sunt persistența SQLite în src/memory.js, verificarea paginilor în src/fetcher.js și src/hunter.js, calculele în src/analysis.js cu reutilizarea src/calc.js, serviciul local în src/server.js și interfața ui/main.tsx. SQLite păstrează starea ca document JSON. Aplicația este destinată unei singure familii. Pașii rămași sunt verificarea termenilor și integrarea fluxurilor fiecărui comerciant, testarea pe termen lung a scorului, testarea după autentificare și validarea livrărilor externe.

## Extinderea pentru nou-născut
La prima pornire, src/newborn.js adaugă zece pagini comerciale din config/newborn.json. Salvează o copie locală data/before-newborn.json înainte de migrare. Această copie poate conține date private și rămâne separată de istoricul activ. Lista orientativă permite alegerea individuală a necesităților. Nu toate sugestiile au oferte asociate. Filtrele Exploratorului arată paginile monitorizate. Prețurile pentru lapte praf sunt comparații comerciale. Nu sunt recomandări medicale sau de alimentație.
## BabyBrain Cloud Edition 3.0
Production Release - Cloudflare Workers
