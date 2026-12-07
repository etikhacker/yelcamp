require("dotenv").config();
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");

const { connectDatabase } = require("../config/db");
const User = require("../models/User");
const Place = require("../models/Place");
const Review = require("../models/Review");
const Favorite = require("../models/Favorite");
const Booking = require("../models/Booking");

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/yellcamp";
const SALT_ROUNDS = 12;

function placeImages(seed) {
  return [
    {
      url: `https://picsum.photos/seed/${seed}-1/1200/800`,
      filename: `${seed}-1.jpg`,
    },
    {
      url: `https://picsum.photos/seed/${seed}-2/1200/800`,
      filename: `${seed}-2.jpg`,
    },
  ];
}

const places = [
  {
    seed: "qiz-qalasi",
    title: "Qız Qalası",
    description:
      "İçərişəhərin ən tanınan simvolu olan Qız Qalası XII əsrə aid silindrik qala qülləsidir. Dar pilləkənlərlə qalxaraq Bakı buxtasına və şəhərin dam örtüklərinə açılan mənzərəni izləmək olar.",
    region: "Bakı",
    category: "tarix",
    location: { lat: 40.3663, lng: 49.8372 },
    address: "İçərişəhər, Qız Qalası küçəsi, Bakı",
    ticketPrice: 15,
  },
  {
    seed: "seki-xan-sarayi",
    title: "Şəki Xan Sarayı",
    description:
      "XVIII əsrə aid Şəki Xan Sarayı rəngli şəbəkə pəncərələri, divar rəsmləri və fasad mozaikaları ilə Azərbaycan memarlığının ən parlaq nümunəsidir. Bələdçi ilə sarayın tarixi və Şəki xanlığının həyatı haqqında məlumat almaq mümkündür.",
    region: "Şəki",
    category: "tarix",
    location: { lat: 41.2045, lng: 47.1976 },
    address: "Şəki, Xan sarayı küçəsi",
    ticketPrice: 20,
  },
  {
    seed: "qobustan-qayaustu",
    title: "Qobustan Qayaüstü Təsvirləri",
    description:
      "Qobustan Milli Qoruğunda minlərlə il yaşı olan qayaüstü təsvirlər, qədim yaşayış mağaraları və palçıq vulkanları yerləşir. Açıq səma altında muzey formasında təşkil olunmuş marşrut ailəvi gəzinti üçün əlverişlidir.",
    region: "Qobustan",
    category: "tarix",
    location: { lat: 40.125, lng: 49.3757 },
    address: "Qobustan qəsəbəsi, Bakıdan 65 km cənub-qərb",
    ticketPrice: 10,
  },
  {
    seed: "xinaliq",
    title: "Xınalıq Kəndi",
    description:
      "Dəniz səviyyəsindən 2350 metr yüksəklikdə yerləşən Xınalıq öz dili, adətləri və terraslı daş evləri ilə Qafqazın ən qədim kəndlərindən biridir. Yerlə ailə naharı və kənd boyunca bələdçili gəzinti proqrama daxil edilə bilər.",
    region: "Quba",
    category: "təbiət",
    location: { lat: 41.1783, lng: 48.13 },
    address: "Xınalıq kəndi, Quba rayonu",
    ticketPrice: 25,
  },
  {
    seed: "goygol",
    title: "Göygöl Milli Parkı",
    description:
      "Zəlzələ nəticəsində yaranan mavi Göygöl və ətrafındakı qarışıq meşələr sakit istirahət üçün idealdır. Göl ətrafında piyada gəzinti, foto-səfəri və meşə pikniki üçün xüsusi marşrutlar mövcuddur.",
    region: "Göygöl",
    category: "təbiət",
    location: { lat: 40.4103, lng: 46.3269 },
    address: "Göygöl Milli Parkı, Göygöl rayonu",
    ticketPrice: 20,
  },
  {
    seed: "lahic",
    title: "Lahıc Kəndi",
    description:
      "Böyük Qafqazın ətəyində yerləşən Lahıc misgərlik sənəti ilə tanınan qədim sənətkar kəndidir. Daş döşəməli küçələr, mis emalatxanaları və yerli kafelər burada gününüzü tarixə aparır.",
    region: "İsmayıllı",
    category: "tarix",
    location: { lat: 40.8483, lng: 48.3833 },
    address: "Lahıc qəsəbəsi, İsmayıllı rayonu",
    ticketPrice: 5,
  },
  {
    seed: "susa-qalasi",
    title: "Şuşa Qalası",
    description:
      "XVIII əsrdə Pənahəli xan tərəfindən tikilmiş Şuşa qalası Qarabağın tarixi-mədəni mərkəzinin simvoludur. Qala divarları boyunca gəzinti şəhərin dağ mənzərəsi və Cıdır düzünə açılan panoraması ilə yadda qalır.",
    region: "Şuşa",
    category: "tarix",
    location: { lat: 39.7533, lng: 46.75 },
    address: "Şuşa şəhəri, Qarabağ",
    ticketPrice: 10,
  },
  {
    seed: "tufandag",
    title: "Tufandağ",
    description:
      "Qəbələnin sıx meşələri və Tufandağ silsiləsi boyunca uzanan dağ marşrutları təbiətsevərlər üçün əvəzolunmazdır. Yay aylarında piyada gəzinti, qışda isə xizək və snoubord üçün infrastruktur fəaliyyət göstərir.",
    region: "Qəbələ",
    category: "təbiət",
    location: { lat: 41.1622, lng: 47.9947 },
    address: "Tufandağ turizm zonası, Qəbələ",
    ticketPrice: 30,
  },
  {
    seed: "naftalan",
    title: "Naftalan Sanatoriyası",
    description:
      "Naftalan nefti ilə müalicəvi vannalar dünyada yalnız bu bölgədə tətbiq olunur. Sanatoriyalarda həkim nəzarəti ilə apparat müalicəsi, masaj və istirahət paketləri təklif edilir.",
    region: "Naftalan",
    category: "istirahət",
    location: { lat: 40.5067, lng: 46.825 },
    address: "Naftalan şəhəri, kurort zonası",
    ticketPrice: 100,
  },
  {
    seed: "atesgah",
    title: "Atəşgah Məbədi",
    description:
      "Suraxanıda yerləşən Atəşgah od məbədi XVII-XVIII əsrlərdə zərdüşt və hindu icmaları tərəfindən istifadə olunmuşdur. Məbədin həyətindəki əbədi od və kiçik muzey ziyarətçiləri tarixi abidə ilə tanış edir.",
    region: "Bakı",
    category: "dini",
    location: { lat: 40.4156, lng: 50.0086 },
    address: "Suraxanı rayonu, Atəşgah yolu, Bakı",
    ticketPrice: 10,
  },
  {
    seed: "sirvansahlar",
    title: "Şirvanşahlar Sarayı",
    description:
      "XV əsrdə tikilmiş Şirvanşahlar Sarayı kompleksi saray, divanxana, türbə və məscidi özündə birləşdirir. İçərişəhərin mərkəzindəki bu abidə Şirvan memarlıq məktəbinin ən yüksək nümunəsidir.",
    region: "Bakı",
    category: "tarix",
    location: { lat: 40.3664, lng: 49.8336 },
    address: "İçərişəhər, Bakı",
    ticketPrice: 15,
  },
  {
    seed: "bibiheybet",
    title: "Bibi-Heybət Məscidi",
    description:
      "Bakı buxtasına baxan Bibi-Heybət məscidi Şərqin ən böyük məscidlərindən biridir. Məscidin bağçasından Xəzər dənizi və şəhərin sahil xətti boyunca geniş mənzərə açılır.",
    region: "Bakı",
    category: "dini",
    location: { lat: 40.3636, lng: 49.8478 },
    address: "Bibi-Heybət qəsəbəsi, Bakı",
    ticketPrice: 0,
  },
  {
    seed: "yeddi-gozel",
    title: "Yeddi Gözəl Şəlaləsi",
    description:
      "Qəbələ rayonunda, sıx meşənin içində yeddi pillə ilə axan Yeddi Gözəl şəlaləsi təbiət gəzintisi üçün məşhur yerdir. Şəlaləyə aparan cığır boyunca çay kənarında istirahət zonaları var.",
    region: "Qəbələ",
    category: "təbiət",
    location: { lat: 41.05, lng: 47.9 },
    address: "Vəndam qəsəbəsi yaxınlığı, Qəbələ",
    ticketPrice: 5,
  },
  {
    seed: "sahdag",
    title: "Şahdağ Milli Parkı",
    description:
      "Şahdağ Milli Parkı Qafqazın ən yüksək zirvələrini, alp çəmənliklərini və buzlaqları əhatə edir. Parkda bələdçili yürüyüş marşrutları, qış idman növləri və unikal bitki örtüyünü müşahidə imkanları mövcuddur.",
    region: "Qusar",
    category: "təbiət",
    location: { lat: 41.2833, lng: 48.1167 },
    address: "Şahdağ Milli Parkı, Qusar rayonu",
    ticketPrice: 40,
  },
  {
    seed: "xudafarin",
    title: "Xudafərin Körpüləri",
    description:
      "Araz çayı üzərində salınmış Xudafərin körpüləri XII-XIII əsrlərə aid mühəndislik abidəsidir. On beş aşırımlı körpü İpək Yolu üzərindəki qədim keçid məntəqəsi kimi tanınır.",
    region: "Cəbrayıl",
    category: "tarix",
    location: { lat: 39.15, lng: 46.9417 },
    address: "Cəbrayıl rayonu, Araz çayı",
    ticketPrice: 0,
  },
  {
    seed: "iceriseher",
    title: "İçərişəhər",
    description:
      "İçərişəhər qala divarları ilə əhatə olunmuş, Qız Qalası və Şirvanşahlar Sarayını özündə saxlayan tarixi mərkəzdir. Daş küçələr, karvansaraylar və xalça dükanları ilə qədim Bakının ab-havasını yaşamaq olar.",
    region: "Bakı",
    category: "şəhər",
    location: { lat: 40.3667, lng: 49.8352 },
    address: "İçərişəhər Dövlət Tarixi-Memarlıq Qoruğu, Bakı",
    ticketPrice: 0,
  },
  {
    seed: "naxcivan-duz",
    title: "Naxçıvan Duz Mağarası",
    description:
      "Duz dağında yerləşən mağara kompleksi təmiz havası və du kristalları ilə tənəffüs yolu xəstəliklərinə təbii terapiya mərkəzi kimi tanınır. Bələdçi ilə mağara turu və du muzeyi ziyarət olunur.",
    region: "Naxçıvan",
    category: "istirahət",
    location: { lat: 39.205, lng: 45.415 },
    address: "Duzdağ, Naxçıvan şəhəri",
    ticketPrice: 12,
  },
  {
    seed: "ilisu",
    title: "İlisu Kəndi",
    description:
      "Qax rayonunun dağlarında yerləşən İlisu kəndi qədim qala, məscid və mineral bulaqları ilə tanınır. Kənd ətrafındakı meşə cığırları günübirlik təbiət gəzintiləri üçün əlverişlidir.",
    region: "Qax",
    category: "təbiət",
    location: { lat: 41.4678, lng: 46.9983 },
    address: "İlisu kəndi, Qax rayonu",
    ticketPrice: 5,
  },
  {
    seed: "quba-cume",
    title: "Quba Cümə Məscidi",
    description:
      "XIX əsrdə tikilmiş Quba Cümə məscidi şəhərin mərkəzində, qədim məhəllədə yerləşir. Məscidin fasadındaki naxışlar və geniş ibadət zalı yerli memarlığın xarakterik xüsusiyyətlərini əks etdirir.",
    region: "Quba",
    category: "dini",
    location: { lat: 41.3436, lng: 48.5081 },
    address: "Quba şəhəri, mərkəzi məhəllə",
    ticketPrice: 0,
  },
  {
    seed: "samaxi-cume",
    title: "Şamaxı Cümə Məscidi",
    description:
      "Şamaxının əsas tarixi abidələrindən olan Cümə məscidi çoxəsrlik tarixə malikdir və zəlzələlərdən sonra bir neçə dəfə bərpa edilmişdir. Məscidin həyəti və minarəsi şəhərin tarixi mərkəzinin görməli yerlərindəndir.",
    region: "Şamaxı",
    category: "dini",
    location: { lat: 40.6303, lng: 48.6414 },
    address: "Şamaxı şəhəri, mərkəzi küçə",
    ticketPrice: 0,
  },
];

const customers = [
  { name: "Aysel Məmmədova", email: "aysel@example.com", password: "Customer123!" },
  { name: "Rəşad Əliyev", email: "rashad@example.com", password: "Customer123!" },
  { name: "Leyla Həsənova", email: "leyla@example.com", password: "Customer123!" },
];

const reviewSeeds = [
  { place: 0, customer: 0, rating: 5, comment: "Gecə işıqlandırması ilə mənzərə heyrətamizdir." },
  { place: 0, customer: 1, rating: 4, comment: "Bilet qiyməti münasibdir, amma izdiham çox idi." },
  { place: 1, customer: 2, rating: 5, comment: "Şəbəkə pəncərələr və divar rəsmləri mütləq görülməlidir." },
  { place: 1, customer: 0, rating: 5, comment: "Bələdçi çox maraqlı danışırdı, təşəkkürlər." },
  { place: 2, customer: 1, rating: 4, comment: "Qayaüstü təsvirlər təsir edicidir, günəşli havada gedin." },
  { place: 4, customer: 0, rating: 5, comment: "Göygölün sakitliyi və meşə havası əla idi." },
  { place: 4, customer: 2, rating: 4, comment: "Piknik üçün gözəl yerdir, zibil qutuları azdır." },
  { place: 7, customer: 1, rating: 5, comment: "Tufandağda qış tətili üçün hər şey var." },
  { place: 9, customer: 2, rating: 4, comment: "Atəşgahda tarixi abidə və muzey maraqlıdır." },
  { place: 16, customer: 0, rating: 4, comment: "Duz mağarasının havası həqiqətən fərqlidir." },
];

async function seed() {
  await connectDatabase(MONGO_URI);

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@yellcamp.az").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin123!";

  if (adminPassword.length < 8) {
    throw new Error("ADMIN_PASSWORD .env-də ən azı 8 simvol olmalıdır.");
  }

  await Promise.all([
    Review.deleteMany({}),
    Favorite.deleteMany({}),
    Booking.deleteMany({}),
    Place.deleteMany({}),
    User.deleteMany({}),
  ]);
  console.log("Köhnə seed datası silindi.");

  const admin = await User.create({
    name: "YellCamp Admin",
    email: adminEmail,
    passwordHash: await bcrypt.hash(adminPassword, SALT_ROUNDS),
    role: "admin",
  });
  console.log(`Admin yaradıldı: ${adminEmail}`);

  const customerPasswordHash = await bcrypt.hash(customers[0].password, SALT_ROUNDS);
  const createdCustomers = [];

  for (const customer of customers) {
    createdCustomers.push(
      await User.create({
        name: customer.name,
        email: customer.email,
        passwordHash: customerPasswordHash,
        role: "customer",
      })
    );
  }
  console.log(`Test müştəriləri yaradıldı: ${createdCustomers.length}`);

  const createdPlaces = [];
  for (const place of places) {
    createdPlaces.push(
      await Place.create({
        title: place.title,
        description: place.description,
        region: place.region,
        category: place.category,
        images: placeImages(place.seed),
        location: place.location,
        address: place.address,
        ticketPrice: place.ticketPrice,
        createdBy: admin._id,
      })
    );
  }
  console.log(`Yerlər yaradıldı: ${createdPlaces.length}`);

  for (const review of reviewSeeds) {
    await Review.create({
      place: createdPlaces[review.place]._id,
      user: createdCustomers[review.customer]._id,
      rating: review.rating,
      comment: review.comment,
    });
  }
  console.log(`Rəylər yaradıldı: ${reviewSeeds.length}`);

  await mongoose.disconnect();
  console.log("Seed tamamlandı.");
}

seed().catch(async (error) => {
  console.error("Seed failed:", error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
