"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
const dictionary = {
  "Inicio": {
    "es": "Inicio",
    "en": "Home",
    "fr": "Accueil",
    "de": "Startseite",
    "it": "Home",
    "pt": "Início"
  },
  "Colecciones": {
    "es": "Colecciones",
    "en": "Collections",
    "fr": "Collections",
    "de": "Kollektionen",
    "it": "Collezioni",
    "pt": "Coleções"
  },
  "Productos": {
    "es": "Productos",
    "en": "Products",
    "fr": "Produits",
    "de": "Produkte",
    "it": "Prodotti",
    "pt": "Produtos"
  },
  "Sobre nosotros": {
    "es": "Sobre nosotros",
    "en": "About us",
    "fr": "À propos",
    "de": "Über uns",
    "it": "Chi siamo",
    "pt": "Sobre nós"
  },
  "Mi cuenta": {
    "es": "Mi cuenta",
    "en": "My account",
    "fr": "Mon compte",
    "de": "Mein Konto",
    "it": "Il mio account",
    "pt": "A minha conta"
  },
  "Buscar productos...": {
    "es": "Buscar productos...",
    "en": "Search products...",
    "fr": "Rechercher des produits...",
    "de": "Produkte suchen...",
    "it": "Cerca prodotti...",
    "pt": "Pesquisar produtos..."
  },
  "Buscar producto...": {
    "es": "Buscar producto...",
    "en": "Search products...",
    "fr": "Rechercher des produits...",
    "de": "Produkte suchen...",
    "it": "Cerca prodotti...",
    "pt": "Pesquisar produtos..."
  },
  "NUEVA COLECCIÓN 2026": {
    "es": "NUEVA COLECCIÓN 2026",
    "en": "NEW COLLECTION 2026",
    "fr": "NOUVELLE COLLECTION 2026",
    "de": "NEUE KOLLEKTION 2026",
    "it": "NUOVA COLLEZIONE 2026",
    "pt": "NOVA COLEÇÃO 2026"
  },
  "Elegancia para": {
    "es": "Elegancia para",
    "en": "Elegance for",
    "fr": "L’élégance au",
    "de": "Eleganz für",
    "it": "Eleganza per",
    "pt": "Elegância para"
  },
  "cada día": {
    "es": "cada día",
    "en": "every day",
    "fr": "quotidien",
    "de": "jeden Tag",
    "it": "ogni giorno",
    "pt": "todos os dias"
  },
  "Comprar ahora": {
    "es": "Comprar ahora",
    "en": "Shop now",
    "fr": "Acheter maintenant",
    "de": "Jetzt einkaufen",
    "it": "Acquista ora",
    "pt": "Comprar agora"
  },
  "Ver colección": {
    "es": "Ver colección",
    "en": "View collection",
    "fr": "Voir la collection",
    "de": "Kollektion ansehen",
    "it": "Vedi la collezione",
    "pt": "Ver coleção"
  },
  "Explora nuestras categorías": {
    "es": "Explora nuestras categorías",
    "en": "Explore our categories",
    "fr": "Explorez nos catégories",
    "de": "Unsere Kategorien entdecken",
    "it": "Esplora le nostre categorie",
    "pt": "Explore as nossas categorias"
  },
  "Moda": {
    "es": "Moda",
    "en": "Fashion",
    "fr": "Mode",
    "de": "Mode",
    "it": "Moda",
    "pt": "Moda"
  },
  "Belleza": {
    "es": "Belleza",
    "en": "Beauty",
    "fr": "Beauté",
    "de": "Beauty",
    "it": "Bellezza",
    "pt": "Beleza"
  },
  "Perfumes": {
    "es": "Perfumes",
    "en": "Fragrances",
    "fr": "Parfums",
    "de": "Düfte",
    "it": "Profumi",
    "pt": "Perfumes"
  },
  "Complementos": {
    "es": "Complementos",
    "en": "Accessories",
    "fr": "Accessoires",
    "de": "Accessoires",
    "it": "Accessori",
    "pt": "Acessórios"
  },
  "Accesorios": {
    "es": "Accesorios",
    "en": "Accessories",
    "fr": "Accessoires",
    "de": "Accessoires",
    "it": "Accessori",
    "pt": "Acessórios"
  },
  "Mujer": {
    "es": "Mujer",
    "en": "Women",
    "fr": "Femme",
    "de": "Damen",
    "it": "Donna",
    "pt": "Mulher"
  },
  "Hombre": {
    "es": "Hombre",
    "en": "Men",
    "fr": "Homme",
    "de": "Herren",
    "it": "Uomo",
    "pt": "Homem"
  },
  "Niños": {
    "es": "Niños",
    "en": "Children",
    "fr": "Enfants",
    "de": "Kinder",
    "it": "Bambini",
    "pt": "Crianças"
  },
  "Cosmética": {
    "es": "Cosmética",
    "en": "Cosmetics",
    "fr": "Cosmétiques",
    "de": "Kosmetik",
    "it": "Cosmetici",
    "pt": "Cosmética"
  },
  "Joyería": {
    "es": "Joyería",
    "en": "Jewellery",
    "fr": "Bijoux",
    "de": "Schmuck",
    "it": "Gioielli",
    "pt": "Joalharia"
  },
  "Todas": {
    "es": "Todas",
    "en": "All",
    "fr": "Toutes",
    "de": "Alle",
    "it": "Tutte",
    "pt": "Todas"
  },
  "Productos destacados": {
    "es": "Productos destacados",
    "en": "Featured products",
    "fr": "Produits vedettes",
    "de": "Ausgewählte Produkte",
    "it": "Prodotti in evidenza",
    "pt": "Produtos em destaque"
  },
  "Cargando productos...": {
    "es": "Cargando productos...",
    "en": "Loading products...",
    "fr": "Chargement des produits...",
    "de": "Produkte werden geladen...",
    "it": "Caricamento prodotti...",
    "pt": "A carregar produtos..."
  },
  "Ordenar": {
    "es": "Ordenar",
    "en": "Sort",
    "fr": "Trier",
    "de": "Sortieren",
    "it": "Ordina",
    "pt": "Ordenar"
  },
  "Precio ↑": {
    "es": "Precio ↑",
    "en": "Price ↑",
    "fr": "Prix ↑",
    "de": "Preis ↑",
    "it": "Prezzo ↑",
    "pt": "Preço ↑"
  },
  "Precio ↓": {
    "es": "Precio ↓",
    "en": "Price ↓",
    "fr": "Prix ↓",
    "de": "Preis ↓",
    "it": "Prezzo ↓",
    "pt": "Preço ↓"
  },
  "Mi carrito": {
    "es": "Mi carrito",
    "en": "My cart",
    "fr": "Mon panier",
    "de": "Mein Warenkorb",
    "it": "Il mio carrello",
    "pt": "O meu carrinho"
  },
  "Tu carrito está vacío": {
    "es": "Tu carrito está vacío",
    "en": "Your cart is empty",
    "fr": "Votre panier est vide",
    "de": "Ihr Warenkorb ist leer",
    "it": "Il carrello è vuoto",
    "pt": "O seu carrinho está vazio"
  },
  "Seguir comprando": {
    "es": "Seguir comprando",
    "en": "Continue shopping",
    "fr": "Continuer mes achats",
    "de": "Weiter einkaufen",
    "it": "Continua gli acquisti",
    "pt": "Continuar a comprar"
  },
  "Resumen": {
    "es": "Resumen",
    "en": "Summary",
    "fr": "Récapitulatif",
    "de": "Übersicht",
    "it": "Riepilogo",
    "pt": "Resumo"
  },
  "Envío": {
    "es": "Envío",
    "en": "Shipping",
    "fr": "Livraison",
    "de": "Versand",
    "it": "Spedizione",
    "pt": "Envio"
  },
  "Finalizar compra": {
    "es": "Finalizar compra",
    "en": "Checkout",
    "fr": "Finaliser la commande",
    "de": "Zur Kasse",
    "it": "Completa l’acquisto",
    "pt": "Finalizar compra"
  },
  "Vaciar carrito": {
    "es": "Vaciar carrito",
    "en": "Empty cart",
    "fr": "Vider le panier",
    "de": "Warenkorb leeren",
    "it": "Svuota carrello",
    "pt": "Esvaziar carrinho"
  },
  "Datos del cliente": {
    "es": "Datos del cliente",
    "en": "Customer details",
    "fr": "Coordonnées",
    "de": "Kundendaten",
    "it": "Dati del cliente",
    "pt": "Dados do cliente"
  },
  "Nombre": {
    "es": "Nombre",
    "en": "First name",
    "fr": "Prénom",
    "de": "Vorname",
    "it": "Nome",
    "pt": "Nome"
  },
  "Apellidos": {
    "es": "Apellidos",
    "en": "Last name",
    "fr": "Nom",
    "de": "Nachname",
    "it": "Cognome",
    "pt": "Apelido"
  },
  "Correo electrónico": {
    "es": "Correo electrónico",
    "en": "Email address",
    "fr": "Adresse e-mail",
    "de": "E-Mail-Adresse",
    "it": "Indirizzo e-mail",
    "pt": "Endereço de e-mail"
  },
  "Teléfono": {
    "es": "Teléfono",
    "en": "Phone",
    "fr": "Téléphone",
    "de": "Telefon",
    "it": "Telefono",
    "pt": "Telefone"
  },
  "Dirección": {
    "es": "Dirección",
    "en": "Address",
    "fr": "Adresse",
    "de": "Adresse",
    "it": "Indirizzo",
    "pt": "Morada"
  },
  "Ciudad": {
    "es": "Ciudad",
    "en": "City",
    "fr": "Ville",
    "de": "Stadt",
    "it": "Città",
    "pt": "Cidade"
  },
  "Código postal": {
    "es": "Código postal",
    "en": "Postal code",
    "fr": "Code postal",
    "de": "Postleitzahl",
    "it": "Codice postale",
    "pt": "Código postal"
  },
  "Pais de entrega": {
    "es": "Pais de entrega",
    "en": "Delivery country",
    "fr": "Pays de livraison",
    "de": "Lieferland",
    "it": "Paese di consegna",
    "pt": "País de entrega"
  },
  "Resumen del pedido": {
    "es": "Resumen del pedido",
    "en": "Order summary",
    "fr": "Récapitulatif de commande",
    "de": "Bestellübersicht",
    "it": "Riepilogo ordine",
    "pt": "Resumo da encomenda"
  },
  "Volver al carrito": {
    "es": "Volver al carrito",
    "en": "Back to cart",
    "fr": "Retour au panier",
    "de": "Zurück zum Warenkorb",
    "it": "Torna al carrello",
    "pt": "Voltar ao carrinho"
  },
  "Pagar ahora": {
    "es": "Pagar ahora",
    "en": "Pay now",
    "fr": "Payer maintenant",
    "de": "Jetzt bezahlen",
    "it": "Paga ora",
    "pt": "Pagar agora"
  },
  "Preparando pago...": {
    "es": "Preparando pago...",
    "en": "Preparing payment...",
    "fr": "Préparation du paiement...",
    "de": "Zahlung wird vorbereitet...",
    "it": "Preparazione pagamento...",
    "pt": "A preparar pagamento..."
  },
  "Comprobar pago anterior": {
    "es": "Comprobar pago anterior",
    "en": "Check previous payment",
    "fr": "Vérifier le paiement précédent",
    "de": "Vorherige Zahlung prüfen",
    "it": "Verifica pagamento precedente",
    "pt": "Verificar pagamento anterior"
  },
  "Gratis": {
    "es": "Gratis",
    "en": "Free",
    "fr": "Gratuit",
    "de": "Kostenlos",
    "it": "Gratuito",
    "pt": "Grátis"
  },
  "Por calcular": {
    "es": "Por calcular",
    "en": "To be calculated",
    "fr": "À calculer",
    "de": "Noch zu berechnen",
    "it": "Da calcolare",
    "pt": "A calcular"
  },
  "Mis datos": {
    "es": "Mis datos",
    "en": "My details",
    "fr": "Mes coordonnées",
    "de": "Meine Daten",
    "it": "I miei dati",
    "pt": "Os meus dados"
  },
  "Mis favoritos": {
    "es": "Mis favoritos",
    "en": "My favourites",
    "fr": "Mes favoris",
    "de": "Meine Favoriten",
    "it": "I miei preferiti",
    "pt": "Os meus favoritos"
  },
  "Mis pedidos": {
    "es": "Mis pedidos",
    "en": "My orders",
    "fr": "Mes commandes",
    "de": "Meine Bestellungen",
    "it": "I miei ordini",
    "pt": "As minhas encomendas"
  },
  "Cerrar sesión": {
    "es": "Cerrar sesión",
    "en": "Sign out",
    "fr": "Se déconnecter",
    "de": "Abmelden",
    "it": "Esci",
    "pt": "Terminar sessão"
  },
  "← Volver al inicio": {
    "es": "← Volver al inicio",
    "en": "← Back to home",
    "fr": "← Retour à l’accueil",
    "de": "← Zur Startseite",
    "it": "← Torna alla home",
    "pt": "← Voltar ao início"
  },
  "Añadir al carrito": {
    "es": "Añadir al carrito",
    "en": "Add to cart",
    "fr": "Ajouter au panier",
    "de": "In den Warenkorb",
    "it": "Aggiungi al carrello",
    "pt": "Adicionar ao carrinho"
  },
  "Ir al carrito": {
    "es": "Ir al carrito",
    "en": "Go to cart",
    "fr": "Voir le panier",
    "de": "Zum Warenkorb",
    "it": "Vai al carrello",
    "pt": "Ir para o carrinho"
  },
  "Producto agotado": {
    "es": "Producto agotado",
    "en": "Out of stock",
    "fr": "Rupture de stock",
    "de": "Ausverkauft",
    "it": "Esaurito",
    "pt": "Esgotado"
  },
  "En stock": {
    "es": "En stock",
    "en": "In stock",
    "fr": "En stock",
    "de": "Auf Lager",
    "it": "Disponibile",
    "pt": "Em stock"
  },
  "Cantidad": {
    "es": "Cantidad",
    "en": "Quantity",
    "fr": "Quantité",
    "de": "Menge",
    "it": "Quantità",
    "pt": "Quantidade"
  },
  "Disponible": {
    "es": "Disponible",
    "en": "Available",
    "fr": "Disponible",
    "de": "Verfügbar",
    "it": "Disponibile",
    "pt": "Disponível"
  },
  "Agotado": {
    "es": "Agotado",
    "en": "Sold out",
    "fr": "Épuisé",
    "de": "Ausverkauft",
    "it": "Esaurito",
    "pt": "Esgotado"
  },
  "Tienda": {
    "es": "Tienda",
    "en": "Shop",
    "fr": "Boutique",
    "de": "Shop",
    "it": "Negozio",
    "pt": "Loja"
  },
  "Información": {
    "es": "Información",
    "en": "Information",
    "fr": "Informations",
    "de": "Informationen",
    "it": "Informazioni",
    "pt": "Informações"
  },
  "Contacto": {
    "es": "Contacto",
    "en": "Contact",
    "fr": "Contact",
    "de": "Kontakt",
    "it": "Contatti",
    "pt": "Contacto"
  },
  "Carrito": {
    "es": "Carrito",
    "en": "Cart",
    "fr": "Panier",
    "de": "Warenkorb",
    "it": "Carrello",
    "pt": "Carrinho"
  },
  "Favoritos": {
    "es": "Favoritos",
    "en": "Favourites",
    "fr": "Favoris",
    "de": "Favoriten",
    "it": "Preferiti",
    "pt": "Favoritos"
  },
  "Buscar": {
    "es": "Buscar",
    "en": "Search",
    "fr": "Rechercher",
    "de": "Suchen",
    "it": "Cerca",
    "pt": "Pesquisar"
  },
  "Cerrar": {
    "es": "Cerrar",
    "en": "Close",
    "fr": "Fermer",
    "de": "Schließen",
    "it": "Chiudi",
    "pt": "Fechar"
  },
  "Aviso legal": {
    "es": "Aviso legal",
    "en": "Legal notice",
    "fr": "Mentions légales",
    "de": "Impressum",
    "it": "Note legali",
    "pt": "Aviso legal"
  },
  "Política de privacidad": {
    "es": "Política de privacidad",
    "en": "Privacy policy",
    "fr": "Politique de confidentialité",
    "de": "Datenschutzerklärung",
    "it": "Informativa sulla privacy",
    "pt": "Política de privacidade"
  },
  "Política de cookies": {
    "es": "Política de cookies",
    "en": "Cookie policy",
    "fr": "Politique de cookies",
    "de": "Cookie-Richtlinie",
    "it": "Informativa sui cookie",
    "pt": "Política de cookies"
  },
  "Condiciones de compra y devoluciones": {
    "es": "Condiciones de compra y devoluciones",
    "en": "Purchase and return terms",
    "fr": "Conditions d’achat et de retour",
    "de": "Kauf- und Rückgabebedingungen",
    "it": "Condizioni di acquisto e reso",
    "pt": "Condições de compra e devolução"
  },
  "ENVÍO GRATIS EN PEDIDOS DESDE 60 €": {
    "es": "ENVÍO GRATIS EN ESPAÑA DESDE 60 €",
    "en": "FREE SHIPPING IN SPAIN FROM €60",
    "fr": "LIVRAISON GRATUITE EN ESPAGNE DÈS 60 €",
    "de": "KOSTENLOSER VERSAND IN SPANIEN AB 60 €",
    "it": "SPEDIZIONE GRATUITA IN SPAGNA DA 60 €",
    "pt": "ENVIO GRÁTIS EM ESPANHA A PARTIR DE 60 €"
  }
} as Record<string, Record<string,string>>;
const languages = {es:"Español",en:"English",fr:"Français",de:"Deutsch",it:"Italiano",pt:"Português"};
type Lang = keyof typeof languages;
const LanguageContext = createContext<{lang:Lang; select:(lang:Lang)=>void}>({lang:"es",select:()=>{}});
export function LanguageProvider({children}:{children:ReactNode}) {
 const [lang,setLang] = useState<Lang>("es");
 useEffect(()=>{try {const saved=localStorage.getItem("dasaia-language");if(saved && Object.prototype.hasOwnProperty.call(languages,saved)) setLang(saved as Lang);}catch{}},[]);
 function select(next:Lang){setLang(next);try{localStorage.setItem("dasaia-language",next);}catch{}}
 return <LanguageContext.Provider value={{lang,select}}>{children}</LanguageContext.Provider>;
}
export function T({text}:{text:string}) {const {lang}=useContext(LanguageContext);return <>{dictionary[text]?.[lang] ?? text}</>;}
export function LanguageSelect(){const {lang,select}=useContext(LanguageContext);return <select aria-label="Language / Idioma" className="max-w-[150px] rounded border bg-white px-2 py-1 text-sm text-black" value={lang} onChange={e=>select(e.target.value as Lang)}>{Object.entries(languages).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select>;}
