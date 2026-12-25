const endpoint = 'https://gymwear-stock-api.03-vutheanh-11a1.workers.dev/v1/stock'
const brands = [
  { name: 'Gymshark', example: 'Vital Seamless', stores: [
    ['www.gymshark.com', 'Mỹ · US'], ['uk.gymshark.com', 'Anh · UK'], ['au.gymshark.com', 'Úc · AU'],
    ['ca.gymshark.com', 'Canada · CA'], ['eu.gymshark.com', 'Châu Âu · EU'], ['row.gymshark.com', 'Quốc tế · ROW'],
  ] },
  { name: 'YoungLA', example: 'Immortal', stores: [
    ['www.youngla.com', 'Mỹ · US'], ['uk.youngla.com', 'Anh · UK'], ['eu.youngla.com', 'Châu Âu · EU'],
  ] },
  { name: 'Breathe Divinity', example: 'DoomTech', stores: [['breathedivinity.com', 'Quốc tế']] },
]

const control = Object.fromEntries([
  'brands', 'store', 'query', 'examples', 'quick-search', 'results', 'status', 'filters', 'size', 'availability', 'refresh', 'error', 'products', 'more', 'search-form',
].map(id => [id, document.getElementById(id)]))
const submit = control['search-form'].querySelector('button[type="submit"]')
const sizeAliases = new Map(Object.entries({
  XXSMALL: '2XS', XSMALL: 'XS', SMALL: 'S', MEDIUM: 'M', LARGE: 'L', XLARGE: 'XL', XXL: '2XL', XXLARGE: '2XL', XXXL: '3XL', XXXLARGE: '3XL',
}))
const number = new Intl.NumberFormat('vi-VN')
const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit' })
let currentBrand = brands[0]
let activeRequest
let lastSearch
let page

function element(tag, className, content) {
  const result = document.createElement(tag)
  if (className) result.className = className
  if (content) result.textContent = content
  return result
}

function chooseBrand(brand, store) {
  currentBrand = brand
  for (const button of control.brands.children) button.setAttribute('aria-pressed', String(button.textContent === brand.name))
  control.store.replaceChildren(...brand.stores.map(([value, label]) => new Option(label, value)))
  if (store) control.store.value = store
  if (brand.stores.length === 1) control.store.disabled = true
  else control.store.disabled = false
  control.query.placeholder = `Ví dụ ${brand.example}`
}

function clearResults() {
  activeRequest?.abort()
  activeRequest = undefined
  lastSearch = undefined
  page = undefined
  submit.disabled = false
  control.size.replaceChildren(new Option('Tất cả size', ''))
  control.availability.value = ''
  control.examples.hidden = false
  control.results.hidden = true
}

function sizeKey(size) {
  const key = size.toUpperCase().replace(/[\s-]/g, '')
  return sizeAliases.get(key) ?? key
}

function variantList(variants) {
  if (!variants.length) return element('p', 'missing-stock', 'Chưa có dữ liệu theo size.')
  const list = element('dl', 'sizes')
  list.setAttribute('aria-label', 'Tồn kho theo size')
  for (const variant of variants) {
    const row = element('div')
    const state = variant.stock === 'out' ? 'Hết hàng' : variant.stock !== 'in' ? 'Chưa rõ' :
      variant.quantity > 0 ? `${number.format(variant.quantity)} cái` : variant.minimum > 0 ? `${number.format(variant.minimum)}+ cái` : 'Còn hàng'
    const count = element('dd', '', state)
    count.dataset.stock = variant.stock
    row.append(element('dt', '', variant.size), count)
    list.append(row)
  }
  return list
}

function productCard(product, variants) {
  const card = element('article', 'product')
  const head = element('div', 'product-head')
  let thumbnail = element('span', 'product-image')
  if (product.image && /^https:\/\//.test(product.image)) {
    thumbnail = element('img', 'product-image')
    thumbnail.src = product.image
    thumbnail.alt = ''
    thumbnail.loading = 'lazy'
    thumbnail.addEventListener('error', () => thumbnail.replaceWith(element('span', 'product-image')), { once: true })
  }
  const title = element('h3')
  if (product.url.startsWith(`https://${lastSearch.store}/products/`)) {
    const link = element('a', '', product.title)
    link.href = product.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    title.append(link)
  } else title.textContent = product.title
  const text = element('div')
  text.append(title)
  const colors = [...new Set(variants.map(item => item.color))]
  if (colors.length === 1 && colors[0] && colors[0] !== 'Default') text.append(element('p', 'product-color', colors[0]))
  head.append(thumbnail, text)
  const body = element('div', 'product-body')
  if (colors.length > 1) {
    const label = element('label', '', 'Màu')
    const select = element('select')
    for (const color of colors) select.add(new Option(color || 'Mặc định', color))
    const stock = element('div')
    const render = () => stock.replaceChildren(variantList(variants.filter(item => item.color === select.value)))
    select.addEventListener('change', render)
    label.append(select)
    body.append(label, stock)
    render()
  } else body.append(variantList(variants))
  card.append(head, body)
  return card
}

function renderResults() {
  if (!page) return
  const size = control.size.value
  const availability = control.availability.value
  const matches = page.items.flatMap(product => {
    const variants = product.variants.filter(item => (!size || sizeKey(item.size) === size) &&
      (!availability || item.stock === availability))
    return variants.length || (!size && !availability) ? [{ product, variants }] : []
  })
  control.filters.hidden = page.items.length === 0
  control.products.replaceChildren(...matches.map(({ product, variants }) => productCard(product, variants)))
  if (matches.length === 0) {
    const message = page.items.length ? 'Các kết quả đã tải chưa có sản phẩm phù hợp với bộ lọc.' : 'Không tìm thấy sản phẩm trong cửa hàng này.'
    control.products.append(element('p', 'missing-stock', message))
  }
  control.more.hidden = !page.nextCursor
  const loaded = page.nextCursor ? `${number.format(page.items.length)} / ${number.format(page.total)}` : number.format(page.items.length)
  const filtered = size || availability ? ` · ${number.format(matches.length)} phù hợp` : ''
  control.status.textContent = `${loaded} sản phẩm${filtered} · ${clock.format(page.checkedAt)} giờ VN`
}

function sizeOptions() {
  const selected = control.size.value
  const sizes = [...new Set(page.items.flatMap(product => product.variants.map(item => sizeKey(item.size))))]
  const standard = ['3XS', '2XS', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL']
  sizes.sort((a, b) => (standard.includes(a) ? standard.indexOf(a) : 99) - (standard.includes(b) ? standard.indexOf(b) : 99) || a.localeCompare(b))
  control.size.replaceChildren(new Option('Tất cả size', ''), ...sizes.map(size => new Option(size === 'ONESIZE' ? 'One size' : size, size)))
  if (sizes.includes(selected)) control.size.value = selected
}

async function search(input, { cursor, keepFilters = false } = {}) {
  activeRequest?.abort()
  const request = new AbortController()
  activeRequest = request
  lastSearch = input
  if (!cursor) {
    page = undefined
    control.products.replaceChildren()
    control.filters.hidden = true
    if (!keepFilters) {
      control.size.value = ''
      control.availability.value = ''
    }
  }
  control.examples.hidden = true
  control.results.hidden = false
  control.error.hidden = true
  control.status.textContent = 'Đang kiểm tra stock…'
  submit.disabled = control.more.disabled = control.refresh.disabled = true
  control.more.hidden = !cursor
  const timer = setTimeout(() => request.abort(), 20_000)
  try {
    const params = new URLSearchParams(input)
    if (cursor) params.set('cursor', cursor)
    const response = await fetch(`${endpoint}?${params}`, { signal: request.signal })
    const result = await response.json().catch(() => null)
    if (!response.ok || !Array.isArray(result?.items)) throw new Error(result?.error ?? 'Chưa lấy được stock. Thử lại sau.')
    if (activeRequest !== request) return
    const products = new Map((cursor ? page.items : []).map(product => [product.url, product]))
    for (const product of result.items) products.set(product.url, product)
    page = { ...result, items: [...products.values()] }
    sizeOptions()
    renderResults()
  } catch (issue) {
    if (activeRequest !== request) return
    if (page) renderResults()
    else control.status.textContent = ''
    control.error.textContent = issue.name === 'AbortError' ? 'Cửa hàng phản hồi chậm. Thử lại.' : issue.message
    control.error.hidden = false
  } finally {
    clearTimeout(timer)
    if (activeRequest === request) {
      activeRequest = undefined
      submit.disabled = control.more.disabled = control.refresh.disabled = false
    }
  }
}

for (const brand of brands) {
  const brandButton = element('button', '', brand.name)
  brandButton.type = 'button'
  brandButton.addEventListener('click', () => {
    if (brand !== currentBrand) { clearResults(); chooseBrand(brand) }
  })
  control.brands.append(brandButton)

  const example = element('button', 'quick')
  example.type = 'button'
  const text = element('span')
  text.append(element('small', '', brand.name), element('strong', '', brand.example))
  const arrow = element('i', 'arrow', '↗')
  arrow.setAttribute('aria-hidden', 'true')
  example.append(text, arrow)
  example.addEventListener('click', () => {
    chooseBrand(brand)
    control.query.value = brand.example
    void search({ store: control.store.value, q: brand.example })
  })
  control['quick-search'].append(example)
}
chooseBrand(currentBrand)

control.store.addEventListener('change', clearResults)
control.size.addEventListener('change', renderResults)
control.availability.addEventListener('change', renderResults)
control.refresh.addEventListener('click', () => { if (lastSearch) void search(lastSearch, { keepFilters: true }) })
control.more.addEventListener('click', () => { if (lastSearch && page?.nextCursor) void search(lastSearch, { cursor: page.nextCursor }) })
control['search-form'].addEventListener('submit', event => {
  event.preventDefault()
  const query = control.query.value.trim()
  if (!query) return
  if (/^https?:/i.test(query)) {
    try {
      const url = new URL(query)
      const brand = brands.find(brand => brand.stores.some(([store]) => store === url.hostname))
      if (brand) chooseBrand(brand, url.hostname)
    } catch { /* The stock service validates product URLs. */ }
  }
  void search({ store: control.store.value, q: query })
})
