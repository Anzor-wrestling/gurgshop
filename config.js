// Технические настройки. Всё, что видит покупатель (WhatsApp, тексты, фон, ссылки),
// меняется в админке во вкладке «Настройки» и хранится в products.json → settings.
// Здесь только значения по умолчанию.
window.SHOP_CONFIG = {
  github: { owner: "Anzor-wrestling", repo: "gurgshop", branch: "main" },
  defaults: {
    whatsapp: "77009000498",
    currency: "₸",
    heroTag: "Экипировка Gurg Team",
    heroTitle1: "GURG",
    heroTitle2: "SHOP",
    heroText: "Форма, перчатки, щитки и шлемы. Заказ в WhatsApp, оплата при получении.",
    heroImage: "images/hero-bg.webp",
    heroDarkness: 72,
    heroMotion: true,
    accent: "#e31b1b",
    pageBg: "#0b0b0b",
    catalogTitle: "Каталог",
    orderNote: "Оплата при получении. Размер и доставку уточним в WhatsApp.",
    orderGreeting: "Здравствуйте! Хочу сделать заказ в Gurg Shop:",
    footerText: "Оплата при получении. Онлайн-оплаты нет.",
    link1Title: "Клуб Gurg Team", link1Url: "https://gurgteam.asia",
    link2Title: "Турниры GFC", link2Url: "https://gfc.gurgteam.asia",
    instagram: "https://www.instagram.com/anzor_coach_kz/",
    showOutOfStock: true
  }
};
