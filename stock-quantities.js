// src/younglaMarkets.ts
var youngLaStores = {
	"www.youngla.com": {
		label: "United States",
		country: "US",
		code: "US"
	},
	"uk.youngla.com": {
		label: "United Kingdom",
		country: "GB",
		code: "UK"
	},
	"eu.youngla.com": {
		label: "Europe",
		country: "DE",
		code: "EU"
	}
};
// src/shopifyMarkets.ts
var breatheDivinityStore = "breathedivinity.com";
var darcSportStore = "shop.darcsport.com";
var shopifyStores = {
	...youngLaStores,
	[breatheDivinityStore]: {
		label: "Global",
		country: "US",
		code: "Global"
	}
};
function isShopifyStore(value) {
	return Object.hasOwn(shopifyStores, value);
}
var shopifyHandle = /^[\p{L}\p{M}\p{N}\p{S}_-]{1,255}$/u;
function readProductLink(raw) {
	try {
		const url = new URL(raw);
		const path = /^\/(?:collections\/[^/]+\/)?products\/([^/]+)\/?$/i.exec(url.pathname)?.[1];
		if (url.protocol !== "https:" || url.username || url.password || url.port || !path) return;
		const handle = decodeURIComponent(path);
		if (shopifyHandle.test(handle)) return {
			store: url.hostname,
			handle
		};
	} catch {}
}
function shopifyProductLink(raw) {
	const link = readProductLink(raw);
	if (link && isShopifyStore(link.store)) return {
		store: link.store,
		handle: link.handle
	};
}
function darcSportProductLink(raw) {
	const link = readProductLink(raw);
	if (link && [
		"shop.darcsport.com",
		"darcsport.com",
		"www.darcsport.com"
	].includes(link.store)) return {
		store: darcSportStore,
		handle: link.handle
	};
}
function shopifyCheckoutPage(raw) {
	if (!raw) return;
	try {
		const url = new URL(raw);
		if (url.protocol === "https:" && !url.port && !url.username && !url.password && (isShopifyStore(url.hostname) || url.hostname === "shop.darcsport.com") && /^\/(?:cart\/c\/|checkouts?\/)[a-z0-9]/i.test(url.pathname)) return {
			url,
			store: url.hostname
		};
	} catch {}
}
// src/types.ts
var STORES = {
	"row.gymshark.com": "ROW",
	"www.gymshark.com": "US",
	"uk.gymshark.com": "UK",
	"ca.gymshark.com": "CA",
	"eu.gymshark.com": "EU",
	"au.gymshark.com": "AU"
};
// src/storefront.ts
var StorefrontError = class extends Error {
	code;
	retryAt;
	constructor(message, code, retryAt) {
		super(message);
		this.code = code;
		this.retryAt = retryAt;
		this.name = "StorefrontError";
	}
};
function productUrl(raw) {
	let url;
	try {
		url = new URL(raw.trim());
	} catch {
		throw new Error("Enter a full Gymshark product URL.");
	}
	const path = url.hostname === "www.gymshark.com" ? url.pathname.replace(/^\/(?:en-US|es-US)(?=\/products\/)/i, "") : url.pathname;
	if (url.protocol !== "https:" || url.username || url.password || url.port || !Object.hasOwn(STORES, url.hostname) || !/^\/products\/[a-z0-9][a-z0-9-]{0,199}\/?$/i.test(path)) throw new Error("Use a product URL from the ROW, US, UK, CA, EU, or AU Gymshark store.");
	return new URL(url.origin + path.replace(/\/$/, "").toLowerCase());
}
function storeFor(url) {
	return productUrl(url).hostname;
}
// src/services/productResolver.ts
var handlePattern = /^[a-z0-9][a-z0-9-]{0,199}$/;
var idPattern = /^\d{1,24}$/;
var record = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
var list = (value) => Array.isArray(value) ? value : [];
var str = (value) => typeof value === "string" ? value.trim() : "";
var id = (value) => typeof value === "number" && Number.isSafeInteger(value) ? String(value) : str(value);
var amount = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
function readScripts(html, attribute) {
	const data = [];
	for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
		if (!attribute.test(match[1])) continue;
		try {
			const value = JSON.parse(match[2]);
			data.push(...Array.isArray(value) ? value.map(record) : [record(value)]);
		} catch {}
	}
	return data;
}
function imageUrl(raw) {
	try {
		const url = new URL(str(raw));
		if (url.protocol === "https:" && !url.username && !url.password && !url.port && [
			"cdn.shopify.com",
			"images.ctfassets.net",
			"assets.gymshark.com",
			"images.gymshark.com"
		].includes(url.hostname)) return url.href;
	} catch {}
}
function readProductSizes(raw) {
	const color = record(raw);
	return list(color.availableSizes).flatMap((rawSize) => {
		const size = record(rawSize);
		const sizeId = id(size.id);
		const label = str(size.size);
		if (!idPattern.test(sizeId) || !label || label.length > 60) return [];
		const stock = color.comingSoonPreview || size.inStock === false || color.inStock === false ? "out" : size.inStock === true ? "in" : "unknown";
		const quantity = size.inventoryQuantity;
		const confirmedQuantity = typeof quantity === "number" && Number.isSafeInteger(quantity) && (stock === "in" && quantity > 0 || stock === "out" && quantity === 0);
		return [{
			id: sizeId,
			label,
			stock,
			price: amount(size.price),
			inventoryQuantity: confirmedQuantity ? quantity : void 0
		}];
	});
}
function readColor(raw, origin, fallbackCurrency) {
	const color = record(raw);
	const productId = id(color.id);
	const label = str(color.colour);
	const handle = str(color.handle);
	if (!idPattern.test(productId) || !label || !handlePattern.test(handle)) return;
	const media = record(color.featuredMedia);
	const currency = str(color.currencyCode) || fallbackCurrency;
	return {
		id: productId,
		label,
		sizes: readProductSizes(color),
		url: origin + "/products/" + handle,
		image: imageUrl(media.url) || imageUrl(media.src),
		price: amount(color.price),
		currency: /^[A-Z]{3}$/.test(currency) ? currency : void 0
	};
}
function parseProduct(html, rawUrl, now = Date.now()) {
	const url = productUrl(rawUrl);
	const data = record(record(record(readScripts(html, /\bid=["']__NEXT_DATA__["']/i)[0]?.props).pageProps).productData);
	const primary = record(data.product);
	const fallbackCurrency = list(readScripts(html, /\btype=["']application\/ld\+json["']/i).find((item) => item["@type"] === "ProductGroup")?.hasVariant).map((item) => str(record(record(item).offers).priceCurrency)).find(Boolean) || "";
	const first = readColor(primary, url.origin, fallbackCurrency);
	if (!first || first.url !== url.href || !str(primary.title)) {
		if (/<title[^>]*>[^<]*(?:captcha|access denied|just a moment|waiting room|attention required|verify you are human)/i.test(html) || /\bid=["'](?:challenge-form|cf-challenge-running|queue-it_page)["']/i.test(html)) throw new StorefrontError("Gymshark displayed an access challenge or waiting room.", "blocked");
		throw new StorefrontError("The Gymshark page did not expose recognizable product data.", "layout");
	}
	const colors = /* @__PURE__ */ new Map([[first.id, first]]);
	for (const raw of list(data.variants)) {
		const color = readColor(raw, url.origin, fallbackCurrency);
		if (color && !colors.has(color.id)) colors.set(color.id, color);
	}
	return {
		id: first.id,
		title: str(primary.title),
		store: storeFor(url.href),
		url: url.href,
		checkedAt: now,
		colors: [...colors.values()]
	};
}
// src/shopify.ts
var shopifyEndpoint = (host) => `https://${host}/api/2026-07/graphql.json`;
// src/services/verifiedGuestCart.ts
var variantPrefix = "gid://shopify/ProductVariant/";
var maxVerifiedLines = 100;
async function createVerifiedGuestCart(lines, countryCode, post) {
	if (lines.length > maxVerifiedLines) throw new StorefrontError(`Select up to ${maxVerifiedLines} variants per checkout.`, "cart");
	const result = (await post(`mutation CreateGuestCart($input: CartInput!) {
    cartCreate(input: $input) {
      cart { id }
      userErrors { code }
      warnings { code }
    }
  }`, { input: {
		lines: lines.map((line) => ({
			merchandiseId: variantPrefix + line.id,
			quantity: line.quantity
		})),
		...countryCode ? { buyerIdentity: { countryCode } } : {}
	} })).cartCreate;
	const id = result?.cart?.id;
	if (!id || result.userErrors?.length || result.warnings?.length) throw new StorefrontError("Shopify could not accept the selected items and quantities in a guest cart.", "cart");
	const { cart } = await post(`query VerifyGuestCart($id: ID!) {
    cart(id: $id) {
      checkoutUrl totalQuantity
      lines(first: ${maxVerifiedLines}) {
        nodes { quantity merchandise { ... on ProductVariant { id } } }
        pageInfo { hasNextPage }
      }
    }
  }`, { id });
	const actual = cart?.lines?.nodes;
	const exact = Array.isArray(actual) && actual.length === lines.length && lines.every((line) => actual.some((item) => item?.merchandise?.id === variantPrefix + line.id && item.quantity === line.quantity));
	if (!cart?.checkoutUrl || cart.lines?.pageInfo?.hasNextPage !== false || !exact || cart.totalQuantity !== lines.reduce((sum, line) => sum + line.quantity, 0)) throw new StorefrontError("The guest cart did not confirm the requested items and quantities.", "cart");
	return cart.checkoutUrl;
}
"jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
// src/services/shopifyStore.ts
function trackedInventory(json, product, preferListing = false) {
	if (!json || product.upcoming || product.appOnly) return product.variants;
	let listing;
	try {
		listing = JSON.parse(json);
	} catch {
		return product.variants;
	}
	const variants = Array.isArray(listing) ? listing : listing?.handle === product.handle ? listing.variants : void 0;
	if (!Array.isArray(variants)) return product.variants;
	const byId = new Map(variants.filter((row) => Number.isSafeInteger(row?.id) && row.inventory_management === "shopify" && Number.isSafeInteger(row.inventory_quantity)).map((row) => [String(row.id), row]));
	return product.variants.map((variant) => {
		const row = byId.get(variant.id);
		if (!row || row.available !== row.inventory_quantity > 0 || !preferListing && row.available !== variant.available) return variant;
		return {
			...variant,
			available: row.available,
			inventoryQuantity: Math.max(row.inventory_quantity, 0)
		};
	});
}
function youngLaPublishedInventory(html, product) {
	const script = /<script\b[^>]*\bid=["']back-in-stock-helper-embedded["'][^>]*>([\s\S]*?)<\/script\s*>/i.exec(html)?.[1];
	return trackedInventory((script && /\b_BISConfig\.product\s*=\s*(\{[^\r\n]+\});/.exec(script)?.[1]) ?? /\bvar productGroup\s*=\s*\{\};\s*var Variants\s*=\s*(\[[^\r\n]+\]);/.exec(html)?.[1], product);
}
function darcSportPublishedInventory(html, product) {
	const script = /<script\b[^>]*\bid=["']swym-snippet["'][^>]*>([\s\S]*?)<\/script\s*>/i.exec(html)?.[1];
	return trackedInventory(script && /\bwindow\.SwymProductInfo\.product\s*=\s*(\{[^\r\n]+\});/.exec(script)?.[1], product, true);
}
function breatheDivinityPublishedInventory(html, product) {
	if (product.upcoming || product.appOnly) return product.variants;
	const limits = new Set([...html.matchAll(/\sdata-remaining-max\s*=\s*["']([1-9]\d*)["']/gi)].map((match) => Number(match[1])));
	const [limit] = limits;
	if (limits.size !== 1 || !Number.isSafeInteger(limit)) return product.variants;
	const quantities = /* @__PURE__ */ new Map();
	for (const [, attrs, json] of html.matchAll(/<script\b([^>]*\sdata-product-remaining-json(?=\s|=|>)[^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
		if (!/\stype\s*=\s*["']application\/json["']/i.test(attrs)) continue;
		let rows;
		try {
			rows = JSON.parse(json);
		} catch {
			continue;
		}
		if (!rows || typeof rows !== "object" || Array.isArray(rows)) continue;
		for (const [id, value] of Object.entries(rows)) {
			const count = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
			if (!/^\d+$/.test(id) || typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) continue;
			const previous = quantities.get(id);
			quantities.set(id, previous === void 0 || previous === count ? count : null);
		}
	}
	return product.variants.map((variant) => {
		const count = quantities.get(variant.id);
		if (count == null || count > 0 !== variant.available) return variant;
		return count >= limit ? {
			...variant,
			inventoryMinimum: limit
		} : {
			...variant,
			inventoryQuantity: count
		};
	});
}
// src/services/darcSportCheckout.ts
function isCartLine(value) {
	const line = value;
	return typeof line?.id === "string" && /^[1-9]\d{0,19}$/.test(line.id) && typeof line.quantity === "number" && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 0x7fffffff;
}
async function createDarcSportGuestCart(lines, cancel, countryCode) {
	if (!Array.isArray(lines) || !lines.length || lines.length > 100 || !lines.every(isCartLine) || new Set(lines.map((line) => line.id)).size !== lines.length) throw new Error("Kiểm tra lại size và số lượng đã chọn. Mỗi giỏ có thể chứa tối đa 100 size.");
	const signal = AbortSignal.any([cancel, AbortSignal.timeout(15e3)]);
	try {
		const target = shopifyCheckoutPage(await createVerifiedGuestCart(lines, countryCode, async (query, variables) => {
			const response = await fetch(shopifyEndpoint(darcSportStore), {
				method: "POST",
				credentials: "omit",
				redirect: "error",
				cache: "no-store",
				signal,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					query,
					variables
				})
			});
			const result = await response.json();
			if (!response.ok || !result.data || result.errors?.length) throw new Error("Shopify did not return cart data.");
			return result.data;
		}));
		if (target?.store === "shop.darcsport.com") return target.url.href;
	} catch (error) {
		cancel.throwIfAborted();
		if (error instanceof StorefrontError && error.code === "cart") throw new Error("Darc Sport chưa xác nhận đủ size và số lượng đã chọn. Kiểm tra lại tồn kho rồi thử lại.");
	}
	throw new Error("Chưa mở được checkout Darc Sport. Thử lại sau.");
}
// src/services/webStockQuantities.ts
function gymsharkQuantities(product, url, html) {
	const listing = parseProduct(html, url.href).colors.find((color) => color.url === url.href);
	if (!listing) return product;
	const sizes = new Map(listing.sizes.map((size) => [size.id, size]));
	return {
		...product,
		variants: product.variants.map((variant) => {
			const size = sizes.get(variant.id);
			if (!size || size.stock === "unknown") return variant;
			return {
				...variant,
				stock: size.stock,
				quantity: size.inventoryQuantity ?? (size.stock === variant.stock ? variant.quantity : void 0),
				minimum: void 0
			};
		})
	};
}
function shopifyQuantities(product, handle, store, html) {
	const listing = {
		handle,
		title: product.title,
		upcoming: false,
		variants: product.variants.filter((variant) => variant.stock !== "unknown").map((variant) => ({
			id: variant.id,
			size: variant.size,
			color: variant.color,
			available: variant.stock === "in"
		}))
	};
	const sizes = new Map((store === "breathedivinity.com" ? breatheDivinityPublishedInventory : store === "shop.darcsport.com" ? darcSportPublishedInventory : youngLaPublishedInventory)(html, listing).map((size) => [size.id, size]));
	return {
		...product,
		variants: product.variants.map((variant) => {
			const size = sizes.get(variant.id);
			if (size?.inventoryQuantity !== void 0) return {
				...variant,
				stock: size.available ? "in" : "out",
				quantity: size.inventoryQuantity,
				minimum: void 0
			};
			if (size?.inventoryMinimum !== void 0 && variant.quantity === void 0) return {
				...variant,
				minimum: size.inventoryMinimum
			};
			return variant;
		})
	};
}
async function readQuantities(store, product, signal) {
	try {
		const gymshark = Object.hasOwn(STORES, store);
		const gymUrl = gymshark ? productUrl(product.url) : void 0;
		const shopify = gymshark ? void 0 : shopifyProductLink(product.url) ?? darcSportProductLink(product.url);
		const url = gymUrl?.href ?? product.url;
		if ((gymUrl?.hostname ?? shopify?.store) !== store) return product;
		const response = await fetch(url, {
			credentials: "omit",
			redirect: "error",
			cache: "no-store",
			signal: AbortSignal.any([signal, AbortSignal.timeout(5e3)])
		});
		if (!response.ok || !response.headers.get("Content-Type")?.includes("text/html") || response.headers.get("cf-mitigated") === "challenge" || response.headers.get("x-amzn-waf-action")) return product;
		const html = await response.text();
		if (gymUrl) return gymsharkQuantities(product, gymUrl, html);
		if (shopify) return shopifyQuantities(product, shopify.handle, store, html);
	} catch {}
	return product;
}
async function readPublishedQuantities(store, products, signal) {
	if (!Object.hasOwn(STORES, store) && ![
		"www.youngla.com",
		"breathedivinity.com",
		"shop.darcsport.com"
	].includes(store)) return products;
	const results = [...products];
	const batchSize = 4;
	for (let offset = 0; offset < products.length && !signal.aborted; offset += batchSize) {
		const batch = await Promise.all(products.slice(offset, offset + batchSize).map((product) => readQuantities(store, product, signal)));
		results.splice(offset, batch.length, ...batch);
	}
	return results;
}
export { createDarcSportGuestCart, readPublishedQuantities };
