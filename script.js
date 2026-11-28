import {
    editProduct,
    openDeleteDialog,
    searchProducts
} from './stock-form.js';
const searchInput = document.querySelector('.products__search');
const statusFilter = document.querySelector('.products__filter');
const locationFilter = document.querySelector('.products__location');
const categoryFilter = document.querySelector('.products__category');
const count = document.querySelector('.products__count');
const emptyStock = document.querySelector('#empty-stock');
const emptySearch = document.querySelector('#empty-search');

let searchResultIds = null;
let searchTimer = null;
let searchRequestVersion = 0;

function updateStats(cards) {
    const totals = {
        total: cards.length,
        good: 0,
        soon: 0,
        expired: 0,
        none: 0,
    };

    for (const card of cards) {
        const status = card.dataset.status;
        totals[status] += 1;
    }

    const statValues = document.querySelectorAll('[data-stat]');

    for (const value of statValues) {
        value.textContent = totals[value.dataset.stat];
    }
}

function updateSearch() {
    const cards = document.querySelectorAll('.products__list .product-card');
    addProductIcons(cards);
    addProductDetailsIcons(cards);
    addProductActionIcons(cards);
    updateStats(cards);
    const selectedStatus = statusFilter.value;
    const selectedLocation = locationFilter.value;
    const selectedCategory = categoryFilter.value;
    let visibleCount = 0;

    for (const card of cards) {
    const matchesSearch = searchResultIds === null
        || searchResultIds.has(card.dataset.id);
        const matchesStatus = selectedStatus == 'all' || card.dataset.status === selectedStatus;

        const matchesLocation = selectedLocation === 'all' || card.dataset.location === selectedLocation;
        const matchesCategory = selectedCategory === 'all' || card.dataset.category === selectedCategory;
        const isVisible = matchesSearch && matchesStatus && matchesLocation && matchesCategory;
        card.hidden = !isVisible;

        if (isVisible) {
            visibleCount += 1;
        }
    }

    count.textContent = `${visibleCount} из ${cards.length}`;
    const hasProducts = cards.length > 0;

    emptyStock.hidden = hasProducts;
    emptySearch.hidden = !hasProducts || visibleCount > 0;

    renderProductTable();
}

searchInput.addEventListener('input', scheduleServerSearch);
statusFilter.addEventListener('change', updateSearch);
locationFilter.addEventListener('change', updateSearch);
categoryFilter.addEventListener('change', updateSearch);
updateSearch();

const sortSelect = document.querySelector('.products__sort');
const productList = document.querySelector('.products__list');

function sortProducts() {
    const cards = Array.from(productList.querySelectorAll('.product-card'));

    cards.sort((first, second) => {
        if (sortSelect.value === 'expiry') {
            const firstDate = first.querySelector('time')?.dateTime ?? '9999-12-31';
            const secondDate = second.querySelector('time')?.dateTime ?? '9999-12-31';

            return firstDate.localeCompare(secondDate);
        }

        const firstName = first.querySelector('h3').textContent.trim();
        const secondName = second.querySelector('h3').textContent.trim();

        return firstName.localeCompare(secondName, 'ru');
    });

    productList.append(...cards);
    renderProductTable();
}

sortSelect.addEventListener('change', sortProducts);
sortProducts();

function createProductCard(item, locations) {
    const template = document.querySelector('#product-template');
    const card = template.content.firstElementChild.cloneNode(true);

    const statuses = {
        fresh: { code: 'good', label: 'Годен' },
        expiring_soon: { code: 'soon', label: 'Скоро истекает' },
        expired: { code: 'expired', label: 'Просрочено' },
        no_date: { code: 'none', label: 'Срок не указан' },
    };

    const status = statuses[item.status] ?? statuses.no_date;

    card.dataset.id = item.id;
    card.dataset.status = status.code;
    card.dataset.category = item.category_id ?? '';
    card.dataset.location = item.storage_location_id ?? '';

    card.querySelector('h3').textContent = item.name;

    card.querySelector('.product-card__quantity').textContent =
        `${item.quantity} ${item.unit ?? ''}`.trim();

    card.querySelector('.product-card__location').textContent =
        locations.get(item.storage_location_id) ?? 'Место хранения не указано';

    const dateElement = card.querySelector('.product-card__date');

    if (item.expiry_date) {
        const time = dateElement.querySelector('time');
        time.dateTime = item.expiry_date;
        time.textContent = item.expiry_date.split('-').reverse().join('.');
    } else {
        dateElement.textContent = 'Срок не указан';
    }

    const badge = card.querySelector('.product-card__status');
    badge.textContent = status.label;
    badge.classList.add(`product-card__status--${status.code}`);

    const editButton = card.querySelector('.product-card__edit');

    editButton.addEventListener('click', () => {
        editProduct(item.id, editButton);
    });

    card.querySelector('.product-card__delete').addEventListener('click', () => {
        openDeleteDialog(item);
    });

    return card;
}

document.addEventListener('stocks-updated', (event) => {
    clearTimeout(searchTimer);
    searchRequestVersion += 1;
    searchResultIds = null;

    const { products, storageLocations } = event.detail;

    const cards = products.map((product) => {
        return createProductCard(product, storageLocations);
    });

    productList.replaceChildren(...cards);
    updateSearch();
    sortProducts();

    if (searchInput.value.trim()) {
        scheduleServerSearch();
    }
});

function renderProductTable() {
    const tableBody = document.querySelector('#products-table-body');
    const cards = document.querySelectorAll('.products__list .product-card');

    tableBody.replaceChildren();

    for (const card of cards) {
        if (card.hidden) {
            continue;
        }

        const row = document.createElement('tr');

        const selectors = [
            'h3',
            '.product-card__quantity',
            '.product-card__location',
            '.product-card__date',
        ];

        for (const selector of selectors) {
            const cell = document.createElement('td');
            cell.textContent = card.querySelector(selector)?.textContent.trim() ?? '';
            if (selector === 'h3') {
                const icon = card.querySelector('.product-icon');

                if (icon) {
                    const name = document.createElement('span');
                    name.textContent = cell.textContent;

                    const content = document.createElement('div');
                    content.className = 'products__table-name';
                    content.append(icon.cloneNode(true), name);

                    cell.replaceChildren(content);
                }
            }

            if (selector === '.product-card__location') {
                const icon = card.querySelector(
                    '.product-card__location .product-detail-icon'
                );

                if (icon) {
                    const text = document.createElement('span');
                    text.textContent = cell.textContent;

                    const content = document.createElement('div');
                    content.className = 'products__table-location';
                    content.append(icon.cloneNode(true), text);

                    cell.replaceChildren(content);
                }
            }
            row.append(cell);
        }

        const statusCell = document.createElement('td');
        const badge = card.querySelector('.product-card__status');
        statusCell.append(badge.cloneNode(true));
        row.append(statusCell);

        const actionsCell = document.createElement('td');
        const actions = document.createElement('div');
        actions.className = 'product-card__actions';

        const cardButtons = card.querySelectorAll('.product-card__actions button');

        for (const cardButton of cardButtons) {
            const button = cardButton.cloneNode(true);
            const isDelete = button.classList.contains('product-card__delete');
            const label = isDelete ? 'Удалить' : 'Редактировать';

            button.setAttribute('aria-label', label);
            button.title = label;
            button.classList.add('products__action');

            button.innerHTML = isDelete
                ? `<svg width="18" height="18" viewBox="0 0 24 24"
                        fill="none" stroke="currentColor" stroke-width="1.5"
                        stroke-linecap="round" stroke-linejoin="round"
                        aria-hidden="true">
                       <path d="M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17"></path>
                   </svg>`
                : `<svg width="18" height="18" viewBox="0 0 24 24"
                        fill="none" stroke="currentColor" stroke-width="1.5"
                        stroke-linecap="round" stroke-linejoin="round"
                        aria-hidden="true">
                       <path d="M16 3L21 8L8 21H3V16L16 3ZM13 6L18 11"></path>
                   </svg>`;

            button.addEventListener('click', () => {
                cardButton.click();
            });

            actions.append(button);
        }

        actionsCell.append(actions);
        row.append(actionsCell);

        tableBody.append(row);
    }
}

const viewButtons = document.querySelectorAll('[data-view]');
const tableWrap = document.querySelector('.products__table-wrap');

for (const button of viewButtons) {
    button.addEventListener('click', () => {
        const showTable = button.dataset.view === 'table';

        productList.hidden = showTable;
        tableWrap.hidden = !showTable;

        for (const viewButton of viewButtons) {
            viewButton.setAttribute(
                'aria-pressed',
                String(viewButton === button)
            );
        }
    });
}

function addProductIcons(cards) {
    const icons = {
        'молоко': 'milk',
        'йогурт': 'yogurt',
        'хлеб': 'bread',
        'рис': 'rice',
        'яблоки': 'apple',
        'соль': 'salt',
    };

    for (const card of cards) {
        if (card.querySelector('.product-icon')) {
            continue;
        }

        const name = card.querySelector('h3').textContent.trim().toLowerCase();
        const iconId = icons[name] ?? 'package';

        const icon = document.createElement('span');
        icon.className = `product-icon product-icon--${iconId}`;
        icon.setAttribute('aria-hidden', 'true');

        icon.innerHTML = `
            <svg viewBox="0 0 24 24">
                <use href="./icons.svg#${iconId}"></use>
            </svg>
        `;

        const heading = card.firstElementChild;
        heading.classList.add('product-card__heading');
        heading.prepend(icon);
    }
}

function addProductDetailsIcons(cards) {
    for (const card of cards) {
        const location = card.querySelector('.product-card__location');
        const locationText = location.textContent.trim().toLowerCase();

        let locationIcon = 'package';

        if (locationText.includes('холодильник')) {
            locationIcon = 'snowflake';
        } else if (locationText.includes('шкаф')) {
            locationIcon = 'cupboard';
        }

        const details = [
            { selector: '.product-card__location', iconId: locationIcon },
            { selector: '.product-card__date', iconId: 'calendar' },
        ];

        for (const detail of details) {
            const element = card.querySelector(detail.selector);

            if (element.querySelector('.product-detail-icon')) {
                continue;
            }

            const text = document.createElement('span');
            text.append(...element.childNodes);
                if (detail.selector == '.product-card__date') {
                    const time = text.querySelector('time');

                    if (time) {
                        text.replaceChildren(time);
                    }
                }

            const icon = document.createElement('span');
            icon.className = 'product-detail-icon';
            icon.setAttribute('aria-hidden', 'true');

            icon.innerHTML = `
                <svg viewBox="0 0 24 24">
                    <use href="./icons.svg#${detail.iconId}"></use>
                </svg>
            `;

            element.classList.add('product-card__detail');
            element.append(icon, text);
        }
    }
}

function addProductActionIcons(cards) {
    for (const card of cards) {
        const buttons = card.querySelectorAll('.product-card__actions button');

        for (const button of buttons) {
            if (button.querySelector('svg')) {
                continue;
            }

            const isDelete = button.classList.contains('product-card__delete');
            const iconId = isDelete ? 'trash' : 'edit';
            const label = isDelete ? 'Удалить' : 'Редактировать';

            button.setAttribute('aria-label', label);
            button.title = label;

            button.innerHTML = `
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <use href="./icons.svg#${iconId}"></use>
                </svg>
            `;
        }
    }
}

const filtersToggle = document.querySelector('.products__filters-toggle');
const extraFilters = document.querySelector('#extra-filters');

filtersToggle.addEventListener('click', () => {
    const shouldOpen = extraFilters.hidden;

    extraFilters.hidden = !shouldOpen;

    filtersToggle.setAttribute(
        'aria-expanded',
        String(shouldOpen)
    );
});

const resetFiltersButton = document.querySelector('#reset-filters');

resetFiltersButton.addEventListener('click', () => {
    searchInput.value = '';
    statusFilter.value = 'all';
    locationFilter.value = 'all';
    categoryFilter.value = 'all';
    sortSelect.value = 'name';

    scheduleServerSearch();
    sortProducts();
    searchInput.focus();
});

function scheduleServerSearch() {
    clearTimeout(searchTimer);

    const version = ++searchRequestVersion;

    searchTimer = setTimeout(() => {
        runServerSearch(version);
    }, 300);
}

async function runServerSearch(version) {
    const section = document.querySelector('.products');
    const loading = document.querySelector('#stock-loading');
    const errorMessage = document.querySelector('#stock-page-error');
    const retryButton = document.querySelector('#stock-retry');
    const query = searchInput.value.trim();

    section.dataset.state = 'loading';
    section.setAttribute('aria-busy', 'true');
    loading.hidden = false;
    errorMessage.textContent = '';
    retryButton.hidden = true;

    try {
        const products = await searchProducts(query);

        if (version !== searchRequestVersion) return;

        searchResultIds = new Set(
            products.map(product => String(product.id))
        );

        updateSearch();
        section.dataset.state = 'ready';
    } catch (error) {
        if (version !== searchRequestVersion) return;

        section.dataset.state = 'error';
        errorMessage.textContent = error.message;
        retryButton.hidden = false;
    } finally {
        if (version === searchRequestVersion) {
            loading.hidden = true;
            section.setAttribute('aria-busy', 'false');
        }
    }
}