(() => {
    const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
    const format = value => money.format(Number(value) || 0);
    const icons = {
        plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12"/></svg>',
        minus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12"/></svg>',
        close: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>',
        courier: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 10h2m8 0h2V8l-2-3H9m0-2v7H7M3 3h6"/><circle cx="5" cy="11" r="1.5"/><circle cx="11" cy="11" r="1.5"/></svg>'
    };
    let current;

    window.openCartUpsell = function (continueCheckout) {
        if (current) return;
        if (!basketMainList?.pickupPointId || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') {
            return continueCheckout();
        }
        const point = Number(basketMainList.pickupPointId);
        const dialog = document.createElement('dialog');
        dialog.className = 'us-sheet';
        dialog.setAttribute('aria-labelledby', 'upsell-title');
        dialog.innerHTML = `
            <div class="us-top">
                <div class="us-handle" aria-hidden="true"></div>
                <header class="us-header">
                    <div><h2 class="us-title" id="upsell-title">Может, ещё что-то?</h2><p class="us-subtitle"></p></div>
                    <button type="button" class="us-close" data-action="close" aria-label="Закрыть">${icons.close}</button>
                </header>
            </div>
            <div class="us-body">
                <div class="us-grid"></div>
                <p class="us-status" role="status"></p>
                <button type="button" class="us-retry" data-action="retry" hidden>Повторить загрузку</button>
                <div class="us-sentinel" aria-hidden="true"></div>
            </div>
            <div class="us-footer">
                <div class="us-delivery" hidden>
                    <div class="us-delivery__row">
                        <span class="us-chip us-chip--current">${icons.courier}<span></span></span>
                        <div class="us-bar" role="progressbar" aria-label="До порога доставки" aria-valuemin="0" aria-valuemax="100"><div class="us-bar__fill"></div></div>
                        <span class="us-chip us-chip--next" hidden></span>
                    </div>
                    <p class="us-delivery__hint"></p>
                </div>
                <p class="us-mutation-error" role="status" hidden></p>
                <div class="us-checkout">
                    <div class="us-total"><span>Итого:</span><strong class="us-total__value"></strong><span class="us-total__note"></span></div>
                    <button type="button" class="us-pay" data-action="checkout">Оформить заказ</button>
                </div>
            </div>`;
        const find = selector => dialog.querySelector(selector);
        const grid = find('.us-grid');
        const body = find('.us-body');
        const status = find('.us-status');
        const retry = find('.us-retry');
        const sentinel = find('.us-sentinel');
        const checkout = find('.us-pay');
        const mutationError = find('.us-mutation-error');
        const controller = new AbortController();
        const products = new Map();
        let cursor = null;
        let anchors;
        let loadingPage = false;
        let more = true;
        let busy = false;
        let gesture;
        const telegram = window.Telegram?.WebApp;
        const restoreSwipes = telegram?.isVerticalSwipesEnabled === true;
        const live = () => current === dialog && dialog.open;
        current = dialog;
        find('.us-subtitle').textContent = basketMainList.pickupPointTitle || '';

        function renderTotals() {
            const cart = basketMainList;
            const includesDelivery = formData.method === 'delivery' || formData.method === null;
            const unavailable = includesDelivery && userAddress && !formNoDelivery.classList.contains('hide');
            const { fullPriceData, fullDeliveryPrice } = getBasketPricing();
            find('.us-total__value').textContent = format(fullPriceData - (unavailable ? fullDeliveryPrice : 0));
            find('.us-total__note').textContent = includesDelivery && !unavailable
                ? (fullDeliveryPrice === 0 ? 'доставка бесплатно' : `с доставкой ${format(fullDeliveryPrice)}`)
                : 'без учёта доставки';

            const delivery = find('.us-delivery');
            delivery.hidden = !includesDelivery || !cart.methodDelivery;
            find('.us-delivery__row').hidden = Boolean(unavailable);
            const sum = Number(cart.sum) || 0;
            const min = Number(cart.minSum) || 0;
            const discountAt = Number(cart.minDiscountSum) || 0;
            const discount = Number(cart.discountSum) || 0;
            const next = sum < min ? min : fullDeliveryPrice > 0 && discount > 0 && sum < discountAt ? discountAt : 0;
            const nextPrice = Math.max(0, fullDeliveryPrice - discount);
            find('.us-chip--current span').textContent = sum < min ? 'мин.' : format(fullDeliveryPrice);
            find('.us-chip--current').classList.toggle('us-chip--free', fullDeliveryPrice === 0 && sum >= min);
            const nextChip = find('.us-chip--next');
            nextChip.hidden = !next;
            nextChip.textContent = sum < min ? format(min) : format(nextPrice);
            const progress = next ? Math.max(0, Math.min(100, Math.round(sum / next * 100))) : 100;
            find('.us-bar').setAttribute('aria-valuenow', progress);
            find('.us-bar__fill').style.width = `${progress}%`;
            find('.us-delivery__hint').textContent = unavailable ? 'По этому адресу пока что не доставляем' : sum < min
                ? `Ещё ${format(min - sum)} до минимальной суммы доставки`
                : next ? `Ещё ${format(next - sum)} до ${nextPrice === 0 ? 'бесплатной доставки' : `доставки за ${format(nextPrice)}`}`
                    : fullDeliveryPrice === 0 ? 'Доставка бесплатная' : `Доставка ${format(fullDeliveryPrice)}`;
            checkout.disabled = busy;
        }

        const cartItem = id => basketMainList.items.find(item => !item.is_gift && Number(item.catalog_id) === id);

        function updateCard(product) {
            const item = cartItem(product.id);
            const qty = Number(item?.count) || 0;
            const stock = Number(item?.available_count ?? product.stock);
            const control = product.control;
            const focused = control.contains(document.activeElement) ? document.activeElement.dataset.action : null;
            product.card.classList.toggle('is-in-cart', qty > 0);
            control.innerHTML = stock <= 0 ? '<span class="us-out">Нет в наличии</span>' : qty > 0
                ? `<div class="us-stepper">
                    <button type="button" data-action="dec" aria-label="Убрать одну позицию">${icons.minus}</button>
                    <span>${qty}</span>
                    <button type="button" data-action="inc" aria-label="Добавить ещё"${qty >= stock ? ' disabled' : ''}>${icons.plus}</button>
                   </div>`
                : `<button type="button" class="us-add" data-action="inc">${icons.plus}<span>Добавить</span></button>`;
            if (focused) (control.querySelector(`[data-action="${focused}"]:enabled`) ||
                control.querySelector('button:enabled') || checkout).focus({ preventScroll: true });
        }

        function addCard(item) {
            const id = Number(item.id);
            if (products.has(id)) return;
            const card = document.createElement('article');
            card.className = 'us-card';
            card.dataset.id = id;
            card.innerHTML = '<div class="us-card__media"></div><h3 class="us-card__name"></h3><div class="us-card__price"></div><div class="us-card__control"></div>';
            card.querySelector('.us-card__name').textContent = item.name;
            card.querySelector('.us-card__price').textContent = format(item.price);
            if (item.image) {
                const image = document.createElement('img');
                image.src = url + item.image;
                image.alt = '';
                image.loading = 'lazy';
                image.draggable = false;
                image.addEventListener('error', () => showMissingCatalogImage(image), { once: true });
                card.firstChild.append(image);
            } else {
                card.firstChild.insertAdjacentHTML('beforeend', catalogImageMarkup(null));
            }
            const product = { id, stock: item.stock, card, control: card.lastChild };
            products.set(id, product);
            grid.append(card);
            updateCard(product);
        }

        function syncCart() {
            if (Number(basketMainList?.pickupPointId) !== point) return dialog.close();
            for (const product of products.values()) updateCard(product);
            renderTotals();
        }

        async function loadPage() {
            if (!live() || loadingPage || !more) return;
            loadingPage = true;
            retry.hidden = true;
            status.textContent = 'Загружаем предложения…';
            try {
                const { data } = await shopApi('cart-recommendations', {
                    bot_id, user_secret_key: user_data.data.secret_key, pickup_point_id: point,
                    ...(cursor ? { cursor, anchors } : {})
                }, { signal: controller.signal, timeout: 4000, retries: 0,
                    validate: payload => Array.isArray(payload.data?.items) });
                if (!live()) return;
                anchors ??= data.anchors;
                cursor = data.next_cursor;
                more = Boolean(cursor);
                data.items.forEach(addCard);
                status.textContent = products.size ? '' : 'Пока нечего предложить';
            } catch {
                if (!live()) return;
                status.textContent = 'Не удалось загрузить предложения.';
                retry.hidden = false;
            } finally {
                loadingPage = false;
            }
            if (live() && retry.hidden && more && body.scrollHeight - body.scrollTop - body.clientHeight < 80) {
                requestAnimationFrame(loadPage);
            }
        }

        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting) && retry.hidden) loadPage();
        }, { root: body, rootMargin: '80px' });

        dialog.addEventListener('click', async event => {
            const button = event.target.closest('button[data-action]');
            const action = button?.dataset.action;
            if (event.target === dialog) {
                const bounds = dialog.getBoundingClientRect();
                if (event.clientY < bounds.top || event.clientX < bounds.left || event.clientX > bounds.right) dialog.close();
            }
            if (action === 'close') return dialog.close();
            if (action === 'retry') return loadPage();
            if (action === 'checkout' && !busy) {
                dialog.close();
                continueCheckout();
                return;
            }
            if (busy || !['inc', 'dec'].includes(action)) return;
            const id = Number(button.closest('[data-id]').dataset.id);
            busy = true;
            checkout.disabled = true;
            grid.setAttribute('aria-busy', 'true');
            mutationError.hidden = true;
            try {
                const result = action === 'inc' ? await addProduct(id, point) : await removeProduct(id, point);
                if (result && action === 'inc' && !result.items.some(item => !item.is_gift && Number(item.catalog_id) === id)) {
                    const product = products.get(id);
                    if (product) product.stock = 0;
                }
                if (!result && live()) {
                    mutationError.textContent = 'Не удалось подтвердить изменение корзины.';
                    mutationError.hidden = false;
                }
            } finally {
                busy = false;
                grid.removeAttribute('aria-busy');
                if (live()) syncCart();
            }
        });

        dialog.addEventListener('touchstart', event => {
            const fromBody = body.contains(event.target);
            if (event.touches.length !== 1 || (fromBody && body.scrollTop > 0)) return;
            const { clientX, clientY } = event.touches[0];
            gesture = { x: clientX, y: clientY, delta: 0, fromBody };
        }, { passive: true });
        dialog.addEventListener('touchmove', event => {
            if (!gesture || event.touches.length !== 1) return;
            const { clientX, clientY } = event.touches[0];
            const dy = clientY - gesture.y;
            if (dy < -8 || Math.abs(clientX - gesture.x) > Math.max(12, dy)) { gesture = null; return; }
            if (dy < 8 || (gesture.fromBody && body.scrollTop > 0)) return;
            gesture.delta = dy;
            if (event.cancelable) event.preventDefault();
            dialog.style.setProperty('--us-drag', `${dy}px`);
        }, { passive: false });
        function endSwipe(event) {
            if (event.type === 'touchend' && gesture?.delta >= 72) dialog.close();
            gesture = null;
            dialog.style.removeProperty('--us-drag');
        }
        dialog.addEventListener('touchend', endSwipe);
        dialog.addEventListener('touchcancel', endSwipe);
        dialog.addEventListener('close', () => {
            controller.abort();
            observer.disconnect();
            document.removeEventListener('shop-cart-updated', syncCart);
            document.removeEventListener('shop-pricing-updated', renderTotals);
            if (current === dialog) {
                current = null;
                if (restoreSwipes) telegram.enableVerticalSwipes?.();
                document.body.classList.remove('us-lock');
            }
            dialog.remove();
        }, { once: true });
        document.body.append(dialog);
        dialog.showModal();
        if (restoreSwipes) telegram.disableVerticalSwipes?.();
        document.body.classList.add('us-lock');
        document.addEventListener('shop-cart-updated', syncCart);
        document.addEventListener('shop-pricing-updated', renderTotals);
        renderTotals();
        observer.observe(sentinel);
        loadPage();
    };
})();
