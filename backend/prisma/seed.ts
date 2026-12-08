import "dotenv/config";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcrypt";
import {
  AuctionCategory,
  AuctionStatus,
  Prisma,
  PrismaClient,
} from "../generated/prisma/client.js";

type DemoUser = {
  id: string;
  fullName: string;
  username: string;
  email: string;
  role: "seller" | "buyer";
  walletBalance: number;
};

type CatalogAuction = {
  slug: string;
  category: AuctionCategory;
  title: string;
  description: string;
  startingPrice: number;
  imageQuery?: string;
  imageMatch: string[];
};

type SeedImage = {
  url: string;
  publicId: string;
  sourceUrl: string;
  title: string;
  artist: string;
  license: string;
  licenseUrl: string;
};

const DEMO_PASSWORD = "GrabitDemo!2026";
const IMAGE_COUNT = 4;
const USER_AGENT = "GrabitDevelopmentSeed/1.0 (local development database)";
const imageManifest = JSON.parse(
  readFileSync(new URL("./seed-images.json", import.meta.url), "utf8"),
) as Record<string, Array<Omit<SeedImage, "publicId"> & { description?: string }>>;

const demoUsers: DemoUser[] = [
  { id: "grabit-demo-seller-01", fullName: "Mira Patel", username: "mira.collects", email: "mira.seller@grabit.test", role: "seller", walletBalance: 42500 },
  { id: "grabit-demo-seller-02", fullName: "Kabir Shah", username: "kabir.vintage", email: "kabir.seller@grabit.test", role: "seller", walletBalance: 31800 },
  { id: "grabit-demo-seller-03", fullName: "Ananya Rao", username: "ananya.archive", email: "ananya.seller@grabit.test", role: "seller", walletBalance: 58750 },
  { id: "grabit-demo-seller-04", fullName: "Dev Mehta", username: "dev.designfinds", email: "dev.seller@grabit.test", role: "seller", walletBalance: 27600 },
  { id: "grabit-demo-buyer-01", fullName: "Ishaan Kapoor", username: "ishaan.k", email: "ishaan.buyer@grabit.test", role: "buyer", walletBalance: 76200 },
  { id: "grabit-demo-buyer-02", fullName: "Tara Menon", username: "tara.menon", email: "tara.buyer@grabit.test", role: "buyer", walletBalance: 63400 },
  { id: "grabit-demo-buyer-03", fullName: "Rohan Desai", username: "rohan.d", email: "rohan.buyer@grabit.test", role: "buyer", walletBalance: 49250 },
  { id: "grabit-demo-buyer-04", fullName: "Sana Qureshi", username: "sana.q", email: "sana.buyer@grabit.test", role: "buyer", walletBalance: 88500 },
];

const catalog: CatalogAuction[] = [
  { slug: "iphone-15-pro", category: AuctionCategory.ELECTRONICS, title: "Apple iPhone 15 Pro · 256 GB · Natural Titanium", description: "Unlocked 256 GB iPhone 15 Pro in Natural Titanium, carefully used and kept in a case. Includes the original box and USB-C cable; battery health is 91%.", startingPrice: 42000, imageMatch: ["iPhone 15 Pro", "iPhone 15 pro"] },
  { slug: "sony-mdr-zx310", category: AuctionCategory.ELECTRONICS, title: "Sony MDR-ZX310 Wired On-Ear Headphones · Black", description: "Lightweight Sony MDR-ZX310 wired headphones with a fold-flat design and 3.5 mm plug. The headband and cable are intact, and both drivers have been tested.", startingPrice: 700, imageMatch: ["MDR-ZX310"] },
  { slug: "canon-eos-r6-ii", category: AuctionCategory.ELECTRONICS, title: "Canon EOS R6 Mark II Mirrorless Camera Body", description: "Full-frame EOS R6 Mark II body with one original battery, charger and body cap. Shutter count is approximately 8,400; sensor and display are in excellent shape.", startingPrice: 98000, imageMatch: ["EOS R6 Mark II", "Canon R6 Mark II"] },
  { slug: "macbook-air-m2", category: AuctionCategory.ELECTRONICS, title: "13-inch MacBook Air M2 · 16 GB · 512 GB SSD", description: "Midnight 13-inch MacBook Air with the M2 chip, 16 GB unified memory and 512 GB storage. Includes its original 35 W charger and has no screen or keyboard damage.", startingPrice: 69000, imageMatch: ["MacBook Air M2", "M2 MacBook Air", "MacBook Air (A2681)"] },
  { slug: "fujifilm-x100v", category: AuctionCategory.ELECTRONICS, title: "Fujifilm X100V Compact Camera · Silver", description: "Silver X100V with the 23 mm f/2 lens, original battery and neck strap. The lens is clear, all controls work, and the camera has been stored in a padded case.", startingPrice: 102000, imageMatch: ["Fujifilm X100V"] },
  { slug: "galaxy-s24-ultra", category: AuctionCategory.ELECTRONICS, title: "Samsung Galaxy S24 Ultra · 256 GB · Titanium Gray", description: "Factory-unlocked Galaxy S24 Ultra with S Pen, original box and USB-C cable. The display is free of scratches and the device has no carrier or account lock.", startingPrice: 56000, imageMatch: ["Galaxy S24 Ultra", "SAMSUNG Galaxy S24 Ultra"] },

  { slug: "ps5-slim-disc", category: AuctionCategory.GAMING, title: "PlayStation 5 Slim Disc Edition · 1 TB", description: "PS5 Slim disc edition with one DualSense controller, HDMI cable and original stand. Factory reset and tested; the disc drive reads games normally.", startingPrice: 31500, imageMatch: ["PlayStation 5 modèle slim", "PlayStation 5 Slim", "PlayStation 5"] },
  { slug: "xbox-360-controller", category: AuctionCategory.GAMING, title: "Xbox 360 Wireless Controller · Black", description: "Genuine black Xbox 360 wireless controller with a clean battery compartment and responsive sticks. A classic spare for a 360 setup or compatible PC receiver.", startingPrice: 1800, imageMatch: ["Xbox-360-Controller-Black", "Xbox 360 Wireless Controller"] },
  { slug: "steam-deck-oled", category: AuctionCategory.GAMING, title: "Steam Deck OLED · 512 GB", description: "512 GB Steam Deck OLED with its original case, charger and screen protector already installed. Buttons, trackpads and battery all test normally.", startingPrice: 43500, imageMatch: ["Steam Deck OLED", "Steam Deck (front)"] },
  { slug: "switch-oled", category: AuctionCategory.GAMING, title: "Nintendo Switch · Neon Red and Blue Joy-Con", description: "Nintendo Switch with neon red and blue Joy-Con, dock, grip, straps, HDMI cable and power adapter. The screen has no dead pixels and both Joy-Con connect reliably.", startingPrice: 15500, imageMatch: ["Nintendo-Switch-Console", "Nintendo Switch"] },
  { slug: "dualsense-edge", category: AuctionCategory.GAMING, title: "Sony DualSense Edge Wireless Controller", description: "DualSense Edge controller with its hard case, replaceable stick modules, back buttons and braided USB cable. All profiles and controls have been tested.", startingPrice: 10500, imageMatch: ["DualSense Edge"] },
  { slug: "logitech-superlight-2", category: AuctionCategory.GAMING, title: "Logitech G Pro X Superlight 2 · White", description: "Lightweight wireless Superlight 2 gaming mouse in white, supplied with its receiver, USB cable and grip tape. Sensor and clicks are fully functional.", startingPrice: 9200, imageMatch: ["Pro X Superlight 2", "Superlight 2"] },

  { slug: "levis-501", category: AuctionCategory.FASHION, title: "Levi's 501 Original Fit Jeans · Dark Indigo · W32 L32", description: "Classic 501 button-fly jeans in dark indigo, tagged W32 L32. The denim has been washed gently and retains its shape, color and original hem.", startingPrice: 2200, imageQuery: "Levi's 501 jeans", imageMatch: ["Levi's 501", "Levi 501", "501 jeans"] },
  { slug: "dr-martens-1460", category: AuctionCategory.FASHION, title: "Dr. Martens 1460 Smooth Leather Boots · UK 8", description: "Black 1460 eight-eye boots in UK size 8 with the classic yellow welt stitching. Worn a handful of times; soles and leather remain in very good condition.", startingPrice: 7800, imageQuery: "Dr Martens 1460 boots", imageMatch: ["Dr Martens 1460", "Dr. Martens 1460", "Doctors 1460"] },
  { slug: "ray-ban-wayfarer", category: AuctionCategory.FASHION, title: "Ray-Ban Original Wayfarer RB2140 · Tortoise", description: "Tortoise-shell Original Wayfarer RB2140 sunglasses with genuine G-15 lenses and the original case. Hinges are firm and lenses have no visible scratches.", startingPrice: 5200, imageQuery: "Ray-Ban Original Wayfarer RB2140", imageMatch: ["Ray-Ban", "Ray Ban"] },
  { slug: "patagonia-nano-puff", category: AuctionCategory.FASHION, title: "Patagonia Nano Puff Jacket · Forge Grey · Men’s M", description: "Lightweight recycled-insulation Nano Puff jacket in Forge Grey, men's medium. It packs small, has intact stitching and zippers, and comes from a smoke-free home.", startingPrice: 8500, imageQuery: "Patagonia Nano Puff Jacket", imageMatch: ["Patagonia Nano-Puff", "Nano Puff"] },
  { slug: "barbour-bedale", category: AuctionCategory.FASHION, title: "Barbour Bedale Waxed Cotton Jacket · Olive · C42", description: "Olive Bedale wax jacket in size C42, recently rewaxed and ready to wear. The cord collar and brass zip are intact; minor patina gives it a well-kept vintage character.", startingPrice: 14200, imageQuery: "Barbour Bedale wax jacket", imageMatch: ["Barbour jacket", "Barbour Bedale"] },
  { slug: "fjallraven-kanken", category: AuctionCategory.FASHION, title: "Fjällräven Kånken Classic Backpack · Graphite", description: "Classic 16-litre Kånken in Graphite with the removable seat pad and reflective logo. Zippers, straps and seams are in good working order.", startingPrice: 3900, imageQuery: "Fjallraven Kanken backpack", imageMatch: ["Fjallraven Kanken", "Fjällräven Kånken"] },

  { slug: "hot-wheels-twin-mill", category: AuctionCategory.COLLECTIBLES, title: "Hot Wheels Redline Twin Mill · Vintage Die-Cast", description: "Vintage Twin Mill Redline die-cast from a private collection. The casting retains its twin-engine profile and original display case; please review the photographs for paint wear.", startingPrice: 6800, imageQuery: "Hot Wheels Twin Mill Redline", imageMatch: ["Hot Wheels Twin Mill", "Twin Mill"] },
  { slug: "lego-fire-brigade", category: AuctionCategory.COLLECTIBLES, title: "LEGO Creator Expert Fire Brigade · Set 10197", description: "Retired 10197 Fire Brigade modular building, assembled once and carefully disassembled for storage. Includes the instruction booklets and sorted original elements; box has shelf wear.", startingPrice: 24800, imageQuery: "LEGO Modular Set 10197 Fire Brigade", imageMatch: ["10197 Fire Brigade", "Set 10197", "Lego Modular"] },
  { slug: "kennedy-half-dollar", category: AuctionCategory.COLLECTIBLES, title: "1964 Kennedy Half Dollar · 90% Silver", description: "1964-dated Kennedy half dollar struck in 90% silver. A clear, carefully stored collector coin; grade is not certified, so judge the condition from the images.", startingPrice: 2100, imageQuery: "1964 Kennedy half dollar", imageMatch: ["1964 Kennedy Half Dollar", "1964-USA-half-dollar-Kennedy"] },
  { slug: "lincoln-vdb-cent", category: AuctionCategory.COLLECTIBLES, title: "1909-S VDB Lincoln Wheat Cent", description: "Collector's 1909-S VDB Lincoln cent with the sought-after designer initials on the reverse. The coin is offered as pictured and is not represented as third-party graded.", startingPrice: 18500, imageQuery: "1909-S VDB Lincoln cent", imageMatch: ["1909-S VDB Lincoln cent", "1909 S VDB"] },
  { slug: "morgan-dollar-1879-s", category: AuctionCategory.COLLECTIBLES, title: "1879-S Morgan Silver Dollar · NGC MS67+", description: "San Francisco-minted 1879-S Morgan dollar in a documented NGC MS67+ holder. The coin's obverse and reverse are pictured; verify the holder and grade details from the accompanying images.", startingPrice: 42500, imageMatch: ["1879S Morgan Dollar", "Morgan silver dollar"] },
  { slug: "morgan-dollar-1899-o", category: AuctionCategory.COLLECTIBLES, title: "1899-O Morgan Silver Dollar", description: "New Orleans-minted 1899-O Morgan silver dollar with the mint mark visible in the reverse design. Offered as a collector coin without a third-party grade.", startingPrice: 8900, imageMatch: ["1899O Morgan Dollar", "1899-O Morgan"] },

  { slug: "air-jordan-2-chicago", category: AuctionCategory.SNEAKERS, title: "Air Jordan 2 Retro OG ‘Chicago’ · US 10", description: "Air Jordan 2 Retro OG in the white, red and black Chicago colorway, men's US 10. Includes the original box and spare laces; outsole wear is light and even.", startingPrice: 11200, imageQuery: "Air Jordan 2 Chicago sneakers", imageMatch: ["Air Jordan 2", "Air Jordan II", "Jordan 2 Chicago"] },
  { slug: "adidas-samba-og", category: AuctionCategory.SNEAKERS, title: "adidas Samba OG · Cloud White / Core Black · US 9", description: "Samba OG with the gum sole and classic leather upper, men's US 9. Worn casually and cleaned after each use; the upper and heel lining remain tidy.", startingPrice: 4900, imageQuery: "Adidas Samba OG shoes", imageMatch: ["Adidas Samba OG", "Samba OG"] },
  { slug: "converse-chuck-70", category: AuctionCategory.SNEAKERS, title: "Converse Chuck Taylor All Star High-Top · US 9", description: "Classic Chuck Taylor All Star high-tops in men's US 9 with the signature canvas upper, rubber toe cap and All Star patch. Clean canvas, intact eyelets and a sound rubber foxing.", startingPrice: 2800, imageQuery: "Converse Chuck Taylor All Star high top", imageMatch: ["All Star", "Chuck Taylor"] },
  { slug: "nike-air-max-1", category: AuctionCategory.SNEAKERS, title: "Nike Air Max 1 ‘University Red’ · US 9.5", description: "Air Max 1 in the University Red colorway, men's US 9.5. Air unit is intact and the suede overlays have been brushed; original box included.", startingPrice: 6100, imageQuery: "Nike Air Max 1 shoes", imageMatch: ["Nike Air Max 1", "Air Max 1"] },
  { slug: "vans-old-skool", category: AuctionCategory.SNEAKERS, title: "Vans Old Skool · Black / White · US 10", description: "Black and white Old Skool skate shoes, men's US 10. The canvas and suede panels are clean, with normal sole wear and no separation.", startingPrice: 2600, imageQuery: "Vans Old Skool shoes", imageMatch: ["Old Skool", "Vans Old Skool"] },
  { slug: "adidas-superstar", category: AuctionCategory.SNEAKERS, title: "adidas Superstar · White / Black · US 9", description: "Classic white leather Superstars with the black three stripes and shell toe, men's US 9. Includes the original laces; uppers have been cleaned and soles remain firm.", startingPrice: 3500, imageQuery: "Adidas Superstar shoes", imageMatch: ["Adidas Superstar"] },

  { slug: "aeron-chair", category: AuctionCategory.FURNITURE, title: "Herman Miller Aeron Chair · Size B · Graphite", description: "Size B Aeron in Graphite with adjustable arms and lumbar support. Mesh is taut, tilt and height controls work smoothly, and the chair has been professionally cleaned.", startingPrice: 48000, imageQuery: "Herman Miller Aeron chair", imageMatch: ["Aeron chair", "Aeron Chair"] },
  { slug: "eames-lounge-chair", category: AuctionCategory.FURNITURE, title: "Eames Lounge Chair and Ottoman · Walnut / Black", description: "Mid-century lounge chair and ottoman in walnut veneer with black leather upholstery. The set is structurally sound, with normal patina and no loose seams.", startingPrice: 178000, imageQuery: "Eames Lounge Chair and Ottoman", imageMatch: ["Eames Lounge Chair", "Eameslounch"] },
  { slug: "ikea-billy", category: AuctionCategory.FURNITURE, title: "IKEA BILLY Bookcase · Birch Effect · 80 × 106 cm", description: "Compact BILLY bookcase in birch effect, 80 by 106 cm. Shelves are straight and clean; includes the back panel and wall-fixing hardware.", startingPrice: 2800, imageQuery: "IKEA BILLY bookcase birch", imageMatch: ["IKEA Billy", "Ikea Billy", "Billy Bookcase"] },
  { slug: "noguchi-table", category: AuctionCategory.FURNITURE, title: "Isamu Noguchi Coffee Table · Black Glass / Walnut", description: "Noguchi-inspired coffee table with the sculptural solid-wood base and glass top. Glass has no chips; the base has been checked for stability and has light surface marks.", startingPrice: 24500, imageQuery: "Isamu Noguchi Coffee Table", imageMatch: ["Noguchi Coffee Table", "Isamu Noguchi, Coffee table"] },
  { slug: "ikea-poang", category: AuctionCategory.FURNITURE, title: "IKEA POÄNG Armchair · Birch Veneer / Black", description: "POÄNG armchair with a birch-veneer frame and black cushion. Frame is stable with no cracks, and the washable cushion cover is freshly laundered.", startingPrice: 4200, imageQuery: "IKEA POANG chair", imageMatch: ["Ikea poäng", "IKEA Series POANG", "IKEA Poäng"] },
  { slug: "teak-sideboard", category: AuctionCategory.FURNITURE, title: "1960s Teak Sideboard · G Plan Fresco Style", description: "Low 1960s teak sideboard with warm grain, sliding doors and generous drawers. Doors run freely and the cabinet is stable; small age marks are consistent with careful use.", startingPrice: 36500, imageQuery: "1960s teak sideboard G Plan Fresco", imageMatch: ["Teak Sideboard", "G Plan Teak Sideboard", "McIntosh Teak Sideboard"] },

  { slug: "hokusai-manga", category: AuctionCategory.BOOKS_MANGA, title: "Hokusai Manga · Antique Illustrated Volume", description: "Antique illustrated Hokusai Manga volume featuring the artist's lively studies and woodblock compositions. Binding and paper show age-appropriate wear; please inspect the scans and condition notes.", startingPrice: 5800, imageMatch: ["Hokusai manga", "sketchbooks of Hokusai"] },
  { slug: "alice-wonderland-1907", category: AuctionCategory.BOOKS_MANGA, title: "Alice’s Adventures in Wonderland · 1907 Illustrated Edition", description: "A collectible 1907 edition of Lewis Carroll's Alice, with illustrations by Charles Robinson. Offered as a vintage book, with foxing and binding wear expected for its age.", startingPrice: 21500, imageMatch: ["Alice's Adventures in Wonderland", "Alice in Wonderland"] },
  { slug: "princess-marys-gift-book", category: AuctionCategory.BOOKS_MANGA, title: "Princess Mary’s Gift Book · 1914 Illustrated Edition", description: "Illustrated 1914 gift annual assembled for Princess Mary's Christmas Fund, featuring contributions from well-known writers and artists. The volume is complete, with expected age toning.", startingPrice: 9600, imageMatch: ["Princess Mary's Gift Book", "Princess Mary’s gift book"] },
  { slug: "pride-prejudice-1894", category: AuctionCategory.BOOKS_MANGA, title: "Pride and Prejudice · 1894 Peacock Edition", description: "A collectible 1894 edition of Jane Austen's novel, known for its decorated green binding and peacock design. Pages show gentle age toning; binding remains intact.", startingPrice: 7200, imageMatch: ["Pride and prejudice", "Pride and Prejudice"] },
  { slug: "frankenstein-1818", category: AuctionCategory.BOOKS_MANGA, title: "Frankenstein · First Edition, 1818", description: "Mary Shelley's novel in its original 1818 three-volume edition, a landmark of early science fiction. Offered as a collectible antique copy with expected age wear.", startingPrice: 8400, imageMatch: ["Frankenstein 1818", "Frankenstein, or the Modern Prometheus"] },
  { slug: "dune-first-edition", category: AuctionCategory.BOOKS_MANGA, title: "Dune · First Edition Cover Study", description: "A collectible first-edition copy of Frank Herbert's Dune, presented for science-fiction collectors. Please review the photographed cover and condition details before bidding.", startingPrice: 6400, imageMatch: ["Dune by Frank Herbert first edition", "Arrakis"] },

  { slug: "kitchenaid-artisan", category: AuctionCategory.OTHER, title: "KitchenAid Artisan Stand Mixer · Empire Red", description: "Empire Red Artisan stand mixer with the 4.8-litre stainless bowl, flat beater, dough hook and wire whip. Motor runs quietly at all speeds and the bowl locks securely.", startingPrice: 24500, imageQuery: "KitchenAid Artisan stand mixer red", imageMatch: ["KitchenAid Artisan", "KitchenAid"] },
  { slug: "fender-player-strat", category: AuctionCategory.OTHER, title: "Fender Player Stratocaster · Polar White", description: "Polar White Player Stratocaster with maple neck, three single-coil pickups and a comfortable setup. Electronics are quiet, frets are in good shape, and a padded gig bag is included.", startingPrice: 48500, imageQuery: "Fender Player Stratocaster Polar White", imageMatch: ["Fender Player Stratocaster", "Player Stratocaster"] },
  { slug: "stanley-quencher", category: AuctionCategory.OTHER, title: "Stanley Quencher H2.0 FlowState Tumbler · 40 oz", description: "40-ounce Quencher H2.0 tumbler with the FlowState lid and reusable straw. The stainless body is clean, lid seals properly, and there are no dents or chips.", startingPrice: 2200, imageQuery: "Stanley Quencher H2.0 tumbler 40 oz", imageMatch: ["Stanley Quencher", "Quencher H2.0"] },
  { slug: "victorinox-classic", category: AuctionCategory.OTHER, title: "Victorinox Swiss Army Knife · Red Scale", description: "Red-scale Victorinox pocket knife with the main blade and integrated cap lifter/bottle opener. The tools open and close cleanly, and the handle has light pocket wear.", startingPrice: 950, imageQuery: "Victorinox red scale pocket knife", imageMatch: ["2006 pocket knife bottle opener"] },
  { slug: "le-creuset-dutch-oven", category: AuctionCategory.OTHER, title: "Le Creuset Signature Round Dutch Oven · 24 cm", description: "24 cm enameled cast-iron Dutch oven with lid, suitable for everyday braises and slow cooking. Interior enamel is intact and the handles are firmly attached.", startingPrice: 14800, imageQuery: "Le Creuset Dutch oven 24 cm", imageMatch: ["Le Creuset", "Lecreuset"] },
  { slug: "polaroid-now", category: AuctionCategory.OTHER, title: "Polaroid Now Instant Camera · Generation 2", description: "Polaroid Now Gen 2 instant camera with USB-C charging cable and wrist strap. Autofocus and flash have been tested; film is not included.", startingPrice: 6900, imageQuery: "Polaroid Now Generation 2 camera", imageMatch: ["Polaroid Now", "Polaroid Now Gen 2"] },
];

const delay = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const isAllowedLicense = (license: string) =>
  /^(CC0|Public domain|CC BY(?:-SA)?(?:\s|$)|Free Art License)/i.test(license.trim());

const requireRowId = <T extends { id?: string }>(row: T, entity: string) => {
  if (!row.id) throw new Error(`Seed ${entity} row is missing its deterministic ID.`);
  return row.id;
};

const parseDatabaseTarget = () => {
  if (process.env.GRABIT_SEED_ENV !== "development") {
    throw new Error("Seeding is disabled. Set GRABIT_SEED_ENV=development explicitly.");
  }

  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error("DATABASE_URL is required; no database connection was opened.");
  }

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL; no database connection was opened.");
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, "")).split("/")[0] ?? "";
  if (
    !localHosts.has(url.hostname.toLowerCase()) ||
    /(^|[-_])(prod|production|live)([-_]|$)/i.test(databaseName)
  ) {
    throw new Error("Seeding only supports a loopback development database; no database connection was opened.");
  }

  return { host: url.hostname, databaseName };
};

const verifyDirectImage = async (url: string) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "HEAD",
        redirect: "follow",
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(15000),
      });

      if (response.ok && response.headers.get("content-type")?.toLowerCase().startsWith("image/")) {
        return true;
      }

      if (response.status === 429 || response.status >= 500) {
        await delay(1000 * (attempt + 1));
        continue;
      }

      return false;
    } catch (error) {
      if (attempt === 2) {
        console.warn(`Image URL check failed: ${url} (${String(error)})`);
        return false;
      }
      await delay(500 * (attempt + 1));
    }
  }

  return false;
};

const loadProductImages = async (
  product: CatalogAuction,
  usedUrls: Set<string>,
) => {
  const matches: SeedImage[] = [];
  const sources = imageManifest[product.slug] ?? [];

  for (const source of sources) {
    if (matches.length === IMAGE_COUNT) break;

    const { url, sourceUrl, title, artist, license, licenseUrl } = source;
    const searchableText = `${title} ${source.description ?? ""}`.toLowerCase();
    const isRelevant = product.imageMatch.some((term) => searchableText.includes(term.toLowerCase()));

    if (
      usedUrls.has(url) ||
      !isRelevant ||
      !isAllowedLicense(license) ||
      /\.(svg|webm|mp4|ogg)(?:$|[?#])/i.test(title)
    ) {
      continue;
    }

    const parsedUrl = new URL(url);
    const parsedSourceUrl = new URL(sourceUrl);
    if (
      parsedUrl.protocol !== "https:" ||
      !["thumb.wikimedia.org", "upload.wikimedia.org"].includes(parsedUrl.hostname) ||
      parsedSourceUrl.protocol !== "https:" ||
      parsedSourceUrl.hostname !== "commons.wikimedia.org"
    ) {
      continue;
    }
    if (!(await verifyDirectImage(url))) {
      console.warn(`Skipping unavailable image: ${title}`);
      continue;
    }

    usedUrls.add(url);
    matches.push({
      url,
      publicId: `wikimedia-${createHash("sha256").update(url).digest("hex").slice(0, 20)}`,
      sourceUrl,
      title,
      artist,
      license,
      licenseUrl,
    });
    await delay(100);
  }

  return matches;
};

const buildImages = async () => {
  const usedUrls = new Set<string>();
  const productImages = new Map<string, SeedImage[]>();

  for (const [index, product] of catalog.entries()) {
    const images = await loadProductImages(product, usedUrls);
    productImages.set(product.slug, images);
    console.log(`${index + 1}/${catalog.length} ${product.title}: ${images.length} verified image(s)`);
  }

  return productImages;
};

const getAuctionSchedule = (categoryIndex: number, itemIndex: number, now: Date) => {
  const createdAt = new Date(now.getTime() - (categoryIndex * 6 + itemIndex + 2) * 86400000);

  if (itemIndex === 0) {
    const startTime = new Date(now.getTime() + (30 + categoryIndex * 12) * 60000);
    return {
      createdAt,
      status: AuctionStatus.UPCOMING,
      startTime,
      endTime: new Date(startTime.getTime() + 8 * 3600000),
    };
  }

  if (itemIndex <= 3) {
    const startTime = new Date(now.getTime() - (3 + itemIndex * 0.4) * 3600000);
    return {
      createdAt,
      status: AuctionStatus.ACTIVE,
      startTime,
      endTime: new Date(now.getTime() + (5 + categoryIndex * 0.25) * 3600000),
    };
  }

  const startTime = new Date(now.getTime() - 36 * 3600000);
  return {
    createdAt,
    status: AuctionStatus.ENDED,
    startTime,
    endTime: new Date(now.getTime() - 28 * 3600000),
  };
};

const getBidder = (index: number) =>
  demoUsers.filter((user) => user.role === "buyer")[index % 4];

const getSeedBidRows = (
  product: CatalogAuction,
  categoryIndex: number,
  itemIndex: number,
  schedule: ReturnType<typeof getAuctionSchedule>,
) => {
  if (schedule.status === AuctionStatus.UPCOMING) return { bids: [], currentPrice: product.startingPrice, winnerId: null };

  const bidCount = schedule.status === AuctionStatus.ENDED ? 3 : 2;
  const increment = Math.ceil(product.startingPrice * 0.01);
  const bidRows = Array.from({ length: bidCount }, (_, bidIndex) => {
    const amount = product.startingPrice + increment * (bidIndex + 1);
    const bidderIndex = categoryIndex * 3 + itemIndex + bidIndex;
    const createdAt = new Date(schedule.startTime.getTime() + (20 + bidIndex * 65) * 60000);

    return {
      id: `grabit-demo-bid-${product.slug}-${bidIndex + 1}`,
      amount: amount.toFixed(2),
      auctionId: `grabit-demo-auction-${product.slug}`,
      userId: getBidder(bidderIndex).id,
      createdAt,
    };
  });

  return {
    bids: bidRows,
    currentPrice: Number(bidRows[bidRows.length - 1].amount),
    winnerId: schedule.status === AuctionStatus.ENDED ? bidRows[bidRows.length - 1].userId : null,
  };
};

const assertCatalog = () => {
  const categoryCounts = new Map<string, number>();
  for (const product of catalog) {
    categoryCounts.set(product.category, (categoryCounts.get(product.category) ?? 0) + 1);
  }

  const expectedCategories = Object.values(AuctionCategory);
  const invalidCounts = expectedCategories.filter((category) => categoryCounts.get(category) !== 6);
  if (catalog.length !== 48 || invalidCounts.length > 0) {
    throw new Error(`Seed catalog must contain exactly six products for each category. Invalid categories: ${invalidCounts.join(", ")}`);
  }
};

const assertNoIdentityCollisions = async (prisma: PrismaClient) => {
  const ids = demoUsers.map((user) => user.id);
  const emails = demoUsers.map((user) => user.email);
  const usernames = demoUsers.map((user) => user.username);
  const existingUsers = await prisma.user.findMany({
    where: { OR: [{ id: { in: ids } }, { email: { in: emails } }, { username: { in: usernames } }] },
    select: { id: true, email: true, username: true },
  });

  for (const user of existingUsers) {
    const expected = demoUsers.find((candidate) => candidate.id === user.id);
    if (!expected || expected.email !== user.email || expected.username !== user.username) {
      throw new Error(`Seed identity collision detected for user ID "${user.id}". No database writes were made.`);
    }
  }
};

const assertNoSeedRowCollisions = async (
  prisma: PrismaClient,
  auctionRows: Prisma.AuctionCreateManyInput[],
  bidRows: Prisma.BidCreateManyInput[],
  walletRows: Prisma.WalletCreateManyInput[],
) => {
  const auctionIds = auctionRows.map((auction) => requireRowId(auction, "auction"));
  const bidIds = bidRows.map((bid) => requireRowId(bid, "bid"));
  const walletIds = walletRows.map((wallet) => requireRowId(wallet, "wallet"));
  const existingAuctions = await prisma.auction.findMany({
    where: { id: { in: auctionIds } },
    select: { id: true, title: true, category: true, sellerId: true },
  });
  for (const auction of existingAuctions) {
    const expected = auctionRows.find((candidate) => candidate.id === auction.id);
    if (
      !expected ||
      expected.title !== auction.title ||
      expected.category !== auction.category ||
      expected.sellerId !== auction.sellerId
    ) {
      throw new Error(`Seed auction ID collision detected for "${auction.id}". No database writes were made.`);
    }
  }

  const existingBids = await prisma.bid.findMany({
    where: { id: { in: bidIds } },
    select: { id: true, amount: true, auctionId: true, userId: true },
  });
  for (const bid of existingBids) {
    const expected = bidRows.find((candidate) => candidate.id === bid.id);
    if (
      !expected ||
      expected.amount !== bid.amount.toFixed(2) ||
      expected.auctionId !== bid.auctionId ||
      expected.userId !== bid.userId
    ) {
      throw new Error(`Seed bid ID collision detected for "${bid.id}". No database writes were made.`);
    }
  }

  const expectedWalletsById = new Map(
    walletRows.map((wallet) => [requireRowId(wallet, "wallet"), wallet.userId]),
  );
  const existingWallets = await prisma.wallet.findMany({
    where: {
      OR: [
        { id: { in: walletIds } },
        { userId: { in: demoUsers.map((user) => user.id) } },
      ],
    },
    select: { id: true, userId: true },
  });
  for (const wallet of existingWallets) {
    const expectedUserId = expectedWalletsById.get(wallet.id);
    if (expectedUserId && expectedUserId !== wallet.userId) {
      throw new Error(`Seed wallet ID collision detected for "${wallet.id}". No database writes were made.`);
    }
  }
};

const seedDatabase = async (productImages: Map<string, SeedImage[]>) => {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.$connect();
    await assertNoIdentityCollisions(prisma);

    const auctionRows: Prisma.AuctionCreateManyInput[] = [];
    const bidRows: Prisma.BidCreateManyInput[] = [];
    const now = new Date();
    const sellers = demoUsers.filter((user) => user.role === "seller");

    for (const [categoryIndex, category] of Object.values(AuctionCategory).entries()) {
      const products = catalog.filter((product) => product.category === category);
      for (const [itemIndex, product] of products.entries()) {
        const schedule = getAuctionSchedule(categoryIndex, itemIndex, now);
        const bidData = getSeedBidRows(product, categoryIndex, itemIndex, schedule);
        const seller = sellers[(categoryIndex + itemIndex) % sellers.length];
        const images = productImages.get(product.slug);

        if (!images?.length) {
          throw new Error(`No verified images are available for "${product.title}". No database writes were made.`);
        }

        auctionRows.push({
          id: `grabit-demo-auction-${product.slug}`,
          title: product.title,
          description: product.description,
          startingPrice: product.startingPrice.toFixed(2),
          currentPrice: bidData.currentPrice.toFixed(2),
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          status: schedule.status,
          category: product.category,
          images: images.map((image): Prisma.InputJsonValue => ({
            url: image.url,
            publicId: image.publicId,
            sourceUrl: image.sourceUrl,
            title: image.title,
            artist: image.artist,
            license: image.license,
            licenseUrl: image.licenseUrl,
          })),
          sellerId: seller.id,
          winnerId: bidData.winnerId,
          createdAt: schedule.createdAt,
          updatedAt: schedule.createdAt,
        });
        bidRows.push(...bidData.bids);
      }
    }

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const userRows: Prisma.UserCreateManyInput[] = demoUsers.map((user, index) => {
      const createdAt = new Date(now.getTime() - (index + 10) * 86400000);
      return {
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        email: user.email,
        password: passwordHash,
        isEmailVerified: false,
        isAdmin: false,
        createdAt,
        updatedAt: createdAt,
      };
    });
    const walletRows: Prisma.WalletCreateManyInput[] = demoUsers.map((user, index) => {
      const createdAt = new Date(now.getTime() - (index + 9) * 86400000);
      return {
        id: `grabit-demo-wallet-${index + 1}`,
        userId: user.id,
        balance: user.walletBalance.toFixed(2),
        createdAt,
        updatedAt: createdAt,
      };
    });

    await assertNoSeedRowCollisions(prisma, auctionRows, bidRows, walletRows);

    const counts = await prisma.$transaction(async (transaction) => {
      const users = await transaction.user.createMany({ data: userRows, skipDuplicates: true });
      const wallets = await transaction.wallet.createMany({ data: walletRows, skipDuplicates: true });
      const auctions = await transaction.auction.createMany({ data: auctionRows, skipDuplicates: true });
      const bids = await transaction.bid.createMany({ data: bidRows, skipDuplicates: true });
      return { users: users.count, wallets: wallets.count, auctions: auctions.count, bids: bids.count };
    });

    const seededAuctions = await prisma.auction.findMany({
      where: { id: { in: auctionRows.map((auction) => requireRowId(auction, "auction")) } },
      select: {
        id: true,
        category: true,
        status: true,
        sellerId: true,
        winnerId: true,
        images: true,
        startingPrice: true,
        currentPrice: true,
      },
    });
    const categoryCounts = new Map<string, number>();
    const statusCounts = new Map<string, number>();
    const sellerIds = new Set(demoUsers.filter((user) => user.role === "seller").map((user) => user.id));
    for (const auction of seededAuctions) {
      categoryCounts.set(auction.category, (categoryCounts.get(auction.category) ?? 0) + 1);
      statusCounts.set(auction.status, (statusCounts.get(auction.status) ?? 0) + 1);
      if (!sellerIds.has(auction.sellerId) || !Array.isArray(auction.images) || auction.images.length < 1) {
        throw new Error(`Post-seed relationship or image verification failed for auction "${auction.id}".`);
      }
    }

    if (seededAuctions.length !== 48 || [...categoryCounts.values()].some((count) => count !== 6)) {
      throw new Error("Post-seed category-count verification failed.");
    }
    if (
      statusCounts.get(AuctionStatus.UPCOMING) !== 8 ||
      statusCounts.get(AuctionStatus.ACTIVE) !== 24 ||
      statusCounts.get(AuctionStatus.ENDED) !== 16
    ) {
      throw new Error("Post-seed auction-status distribution verification failed.");
    }

    const seededUsers = await prisma.user.count({
      where: { id: { in: demoUsers.map((user) => user.id) } },
    });
    if (seededUsers !== demoUsers.length) {
      throw new Error(`Post-seed user verification failed: expected ${demoUsers.length}, found ${seededUsers}.`);
    }

    const seededBids = await prisma.bid.findMany({
      where: { auctionId: { in: auctionRows.map((auction) => requireRowId(auction, "auction")) } },
      select: { id: true, auctionId: true, userId: true, amount: true },
    });
    const buyerIds = new Set(demoUsers.filter((user) => user.role === "buyer").map((user) => user.id));
    if (seededBids.some((bid) => !buyerIds.has(bid.userId))) {
      throw new Error("Post-seed bid-buyer relationship verification failed.");
    }
    const bidsByAuction = new Map<string, typeof seededBids>();
    for (const bid of seededBids) {
      bidsByAuction.set(bid.auctionId, [...(bidsByAuction.get(bid.auctionId) ?? []), bid]);
    }
    for (const auction of seededAuctions) {
      const bids = bidsByAuction.get(auction.id) ?? [];
      const highestBid = bids.reduce((highest, bid) => (bid.amount.greaterThan(highest) ? bid.amount : highest), auction.startingPrice);
      if (!auction.currentPrice.equals(highestBid)) {
        throw new Error(`Post-seed current-price verification failed for auction "${auction.id}".`);
      }
      if (auction.status === AuctionStatus.ENDED && auction.winnerId !== bids.find((bid) => bid.amount.equals(highestBid))?.userId) {
        throw new Error(`Post-seed winner verification failed for auction "${auction.id}".`);
      }
      if (auction.status === AuctionStatus.UPCOMING && bids.length !== 0) {
        throw new Error(`Upcoming auction "${auction.id}" unexpectedly has bids.`);
      }
    }
    if (seededBids.length !== bidRows.length) {
      throw new Error(`Post-seed bid-count verification failed: expected ${bidRows.length}, found ${seededBids.length}.`);
    }

    const walletsAfterSeed = await prisma.wallet.count({
      where: { userId: { in: demoUsers.map((user) => user.id) } },
    });
    if (walletsAfterSeed !== demoUsers.length) {
      throw new Error(`Post-seed wallet verification failed: expected ${demoUsers.length}, found ${walletsAfterSeed}.`);
    }

    console.log("Seed completed. Newly inserted rows:");
    console.log(JSON.stringify(counts, null, 2));
    console.log(`Auctions verified: ${seededAuctions.length} (6 in each category).`);
    console.log("Auction statuses verified: 8 upcoming, 24 active, 16 ended.");
    console.log(`Users verified: ${seededUsers}.`);
    console.log(`Bids verified: ${seededBids.length}; wallets verified: ${walletsAfterSeed}.`);
  } finally {
    await prisma.$disconnect();
  }
};

const main = async () => {
  const databaseTarget = parseDatabaseTarget();
  assertCatalog();

  console.log(`Preparing seed images for ${catalog.length} auctions from the curated manifest.`);
  const productImages = await buildImages();
  const imageCount = [...productImages.values()].reduce((total, images) => total + images.length, 0);
  const shortfalls = [...productImages.entries()].filter(([, images]) => images.length < IMAGE_COUNT);
  console.log(`Verified ${imageCount} unique image URL(s); ${shortfalls.length} auction(s) have fewer than ${IMAGE_COUNT} suitable licensed images.`);
  if (shortfalls.length > 0) {
    for (const [slug, images] of shortfalls) console.warn(`${slug}: ${images.length}/${IMAGE_COUNT} suitable images`);
  }

  if (process.argv.includes("--dry-run")) {
    console.log(`Dry run only. No database connection opened. Target: ${databaseTarget.host}/${databaseTarget.databaseName}.`);
    return;
  }

  const missingImages = [...productImages.entries()].filter(([, images]) => images.length === 0);
  if (missingImages.length > 0) {
    throw new Error(`No verified image was found for ${missingImages.length} auction(s). No database writes were made.`);
  }

  console.log(`Seeding local development database ${databaseTarget.host}/${databaseTarget.databaseName}.`);
  await seedDatabase(productImages);
};

main().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exitCode = 1;
});
