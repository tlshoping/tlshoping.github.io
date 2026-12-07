function escapeBasketText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

let cartReadPromise;
let cartWriteQueue = Promise.resolve();
let cartPendingWrites = 0;
let cartRevision = 0;
let cartNeedsReconcile = false;
const validCart = value => Boolean(value.data && Array.isArray(value.data.items));

let appliedPromoCode = null;
let appliedPromoData = null;

function getAppliedPromo() {
    const promo = basketMainList?.promo;
    if (promo?.valid) return promo;
    if (appliedPromoData?.valid) return appliedPromoData;
    return null;
}
function renderBasketState(data) {
    if (document.getElementById('loading')?.dataset.checkoutLock === 'true') return;
    // Checkout-hour loading must not hold the cart mutation queue or the whole-page spinner.
    Promise.resolve(create_basket(data)).catch(error => showShopFailure(error));
    document.dispatchEvent(new Event('shop-cart-updated'));
}

function get_basket({ reconcile = false, background = false } = {}) {
    if (!user_data?.data?.secret_key || (background && (document.hidden || navigator.onLine === false))) return Promise.resolve(null);
    if (cartPendingWrites && !reconcile) return Promise.resolve(basketMainList);
    if (cartReadPromise) return cartReadPromise;
    const revision = cartRevision;
    cartReadPromise = (async () => {
        try {
            const cartData = { bot_id, user_secret_key: user_data.data.secret_key };
            if (appliedPromoCode) cartData.promo_code = appliedPromoCode;
            const payload = await shopApi('get-cart', cartData, { validate: validCart });
            if (revision !== cartRevision) return null;
            basketMainList = payload.data;
            cartNeedsReconcile = false;
            renderBasketState(payload.data);
            return payload.data;
        } catch (error) {
            showShopFailure(error, () => get_basket({ reconcile: true }), 'Не удалось обновить корзину. Последние данные остаются на экране.');
            return null;
        } finally {
            loading.classList.add('hide');
            cartReadPromise = null;
        }
    })();
    return cartReadPromise;
}

function mutateCart(name, data) {
    cartPendingWrites++;
    cartRevision++;
    const result = cartWriteQueue.then(async () => {
        try {
            // A lost write response is ambiguous: read the server state before another mutation.
            if (cartReadPromise) await cartReadPromise;
            if (cartNeedsReconcile && !(await get_basket({ reconcile: true }))) return;
            const payload = await shopApi(name, { bot_id, user_secret_key: user_data.data.secret_key, ...data }, { validate: validCart });
            if (appliedPromoCode) {
                await get_basket({ reconcile: true });
            } else {
                basketMainList = payload.data;
                renderBasketState(payload.data);
            }
            return payload.data;
        } catch (error) {
            cartNeedsReconcile = true;
            showShopFailure(error, () => get_basket({ reconcile: true }),
                'Не удалось подтвердить изменение корзины. Обновите её перед следующим действием.');
        } finally { cartPendingWrites--; }
    });
    cartWriteQueue = result.catch(error => { showShopFailure(error); });
    return cartWriteQueue;
}

function addProduct(product_id, pickupPointId) {
    return mutateCart('cart-add', { catalog_id: product_id, pickup_point_id: pickupPointId, count: 1 });
}
function removeProduct(product_id, pickupPointId, count = 1) {
    return mutateCart('cart-remove', { catalog_id: product_id, pickup_point_id: pickupPointId, count });
}
function delete_all_product() { return mutateCart('remove-all-cart', {}); }

function setPromoError(message) {
    const input = document.getElementById('promoCodeInput');
    const error = document.getElementById('promoCodeError');
    input?.classList.toggle('input_incorrect', Boolean(message));
    if (error) {
        error.textContent = message || '';
        error.classList.toggle('hide', !message);
    }
}

function refreshPromoButton() {
    const apply = document.getElementById('promoCodeApply');
    if (!apply) return;
    if (appliedPromoCode) {
        apply.textContent = 'Убрать';
        apply.classList.remove('disactive');
    } else {
        apply.textContent = 'Применить';
        apply.classList.add('disactive');
    }
}

async function applyPromoCode(code) {
    const value = String(code ?? '').trim();
    if (!value) {
        if (appliedPromoCode) {
            appliedPromoCode = null;
            appliedPromoData = null;
            setPromoError('');
            refreshPromoButton();
            await get_basket({ reconcile: true });
        } else {
            setPromoError('Введите промокод');
        }
        return;
    }

    appliedPromoCode = value;
    appliedPromoData = null;
    setPromoError('');
    try {
        await get_basket({ reconcile: true });
        const promo = basketMainList?.promo;
        if (promo?.valid) {
            appliedPromoData = promo;
            if (promoCodeInput) promoCodeInput.value = value;
            refreshPromoButton();
        } else {
            appliedPromoCode = null;
            setPromoError(promo?.reason || 'Промокод недействителен');
            refreshPromoButton();
        }
    } catch (error) {
        appliedPromoCode = null;
        setPromoError('Не удалось проверить промокод');
        refreshPromoButton();
    }
}

function startBasketRefresh(immediate = false) {
    clearTimeout(basketUpdateInterval);
    if (document.getElementById('loading')?.dataset.checkoutLock === 'true') return;
    if (document.hidden || navigator.onLine === false || !user_data?.data?.secret_key) return;
    basketUpdateInterval = setTimeout(async () => {
        await get_basket({ background: true });
        startBasketRefresh();
    }, immediate ? 0 : 60000);
}
document.addEventListener('visibilitychange', () => startBasketRefresh(!document.hidden));
window.addEventListener('online', () => startBasketRefresh(true));
window.addEventListener('offline', () => clearTimeout(basketUpdateInterval));

deleteAllProducts.addEventListener('click', () => {
    delete_all_product();
});

async function getAllStopHours(pickupPointId, method) {
    const payload = await shopApi('get-stop', { bot_id, pickupPointId, method },
        { ttl: 15000, validate: value => Array.isArray(value.data) });
    return payload.data;
}

let basketHandlers = [];

function basketCartManagement(basket_list) {
    // Удаляем старые обработчики
    basketHandlers.forEach(handler => {
        handler.element.removeEventListener('click', handler.listener);
    });
    basketHandlers = [];

    let products = document.getElementsByClassName('basket_product');
    for (let i = 0; i < products.length; i++) {
        if (products[i].classList.contains('basket-gift')) continue;
        let minus = products[i].getElementsByClassName('basket_product_minus')[0];
        let plus = products[i].getElementsByClassName('basket_product_plus')[0];
        let trash = products[i].getElementsByClassName('basket_product_trash')[0];
        let count = products[i].getElementsByClassName('basket_product_add_text')[0];

        const plusHandler = async () => {
            if (plus.classList.contains('disactive') || plus.dataset.pending === 'true') return;
            plus.dataset.pending = 'true';
            try {
                await addProduct(products[i].id.split('_')[1], basket_list.pickupPointId);
            } finally {
                delete plus.dataset.pending;
            }
        };

        const minusHandler = async () => {
            await removeProduct(products[i].id.split('_')[1], basket_list.pickupPointId);
        };

        const trashHandler = async () => {
            await removeProduct(products[i].id.split('_')[1], basket_list.pickupPointId, parseInt(count.innerHTML));
        };

        plus.addEventListener('click', plusHandler);
        minus.addEventListener('click', minusHandler);
        trash.addEventListener('click', trashHandler);

        // Сохраняем обработчики для последующего удаления
        basketHandlers.push(
            { element: plus, listener: plusHandler },
            { element: minus, listener: minusHandler },
            { element: trash, listener: trashHandler }
        );
    }
}

function cartManagement(pickupPointData) { //Манипуляция количеством в корзине из каталога
    let product = document.getElementsByClassName('product');
    let cartProduct = document.getElementsByClassName('cart_product');

    for (let i = 0; i < product.length; i++) {

        let addNone = product[i].getElementsByClassName('add_none_text')[0];
        let minus = product[i].getElementsByClassName('minus')[0];
        let plus = product[i].getElementsByClassName('plus')[0];
        let cartAddNone = cartProduct[i].getElementsByClassName('cart_add_none_text')[0];
        let cartMinus = cartProduct[i].getElementsByClassName('cart_minus')[0];
        let cartPlus = cartProduct[i].getElementsByClassName('cart_plus')[0];

        addNone.addEventListener('click', async () => {
            editProductCount(await addProduct(product[i].id, pickupPointData.id), pickupPointData);
        });
        cartAddNone.addEventListener('click', async () => {
            editProductCount(await addProduct(product[i].id, pickupPointData.id), pickupPointData);
        });
        plus.addEventListener('click', async () => {
            if (plus.classList.contains('disactive')) return;
            editProductCount(await addProduct(product[i].id, pickupPointData.id), pickupPointData);
        });
        cartPlus.addEventListener('click', async () => {
            if (cartPlus.classList.contains('disactive')) return;
            editProductCount(await addProduct(product[i].id, pickupPointData.id), pickupPointData);
        });
        minus.addEventListener('click', async () => {
            editProductCount(await removeProduct(product[i].id, pickupPointData.id), pickupPointData);
        });
        cartMinus.addEventListener('click', async () => {
            editProductCount(await removeProduct(product[i].id, pickupPointData.id), pickupPointData);
        });

    };

};

function editCartProductCount(basket_list) {
    for (let i = 0; i < basket_list.items.length; i++) {
        if (basket_list.items[i].is_gift) continue;
        let cartProduct = document.getElementById(`basket_${basket_list.items[i].catalog_id}`);
        const plus = cartProduct?.getElementsByClassName('basket_product_plus')[0];
        const atLimit = Number(basket_list.items[i].count) >= Number(basket_list.items[i].available_count);
        plus?.classList.toggle('disactive', atLimit);
        plus?.setAttribute('aria-disabled', String(atLimit));
    };
};

let basketRenderRevision = 0;
async function create_basket(basket_list) { //Генерация корзины
    const revision = ++basketRenderRevision;
    console.log('Вызов функции create_basket() выполнен!');
    let basket_product = document.getElementsByClassName('basket_product');
    for (let i = 0; i < basket_product.length;) {
        basket_product[0].remove();
    };
    let basket_empty = document.getElementsByClassName('basket_empty')[0];
    let basket_full = document.getElementsByClassName('basket_full')[0];
    let basket_product_list = document.getElementsByClassName('basket_product_list')[0];

    console.log(basket_list);

    if (basket_list['items'].length > 0) {

        selectedPickupPointData = getPickupPointDataById(basket_list.pickupPointId);

        basketCount.classList.remove('hide');
        basketCount.innerHTML = basket_list.countItems;
        basketAdress.innerHTML = basket_list.pickupPointTitle + ' - ' + basket_list.pickupPointAddress;

        basket_empty.classList.add('hide');
        basket_full.classList.remove('hide');
        for (let i = 0; i < basket_list['items'].length; i++) {
            let basket_product = document.createElement('article');
            basket_product_list.append(basket_product);
            basket_product.outerHTML = `
                    <article class="basket_product ${basket_list.items[i].is_gift ? 'basket-gift' : ''}" id="basket_${basket_list.items[i].is_gift ? 'gift_' : ''}${parseInt(basket_list['items'][i]['catalog_id'])}">
                        <div class="container">
                            ${basket_list.items[i].image200 ? `<img src="${escapeBasketText(url + basket_list.items[i].image200)}?t=${Date.now()}" class="basket_product_img" loading="lazy" fetchpriority="auto" aria-hidden="true" draggable="false" style="object-fit: contain; object-position: 50% 50%;">` : ''}
                        </div>
                        <div class="basket_product_info">
                            <p class="basket_product_name">${escapeBasketText(basket_list['items'][i]['title'])}</p>
                            ${!basket_list.items[i].is_gift && basket_list.items[i].description ? `<p class="basket_product_description">${escapeBasketText(basket_list.items[i].description)}</p>` : ''}
                            ${basket_list.items[i].is_gift ? '<p class="basket-gift-label">Подарок · количество рассчитывается автоматически</p>' : ''}
                            <div class="basket_product_price_info">
                                <p class="basket_product_price">${basket_list['items'][i]['price']} ₽</p>
                            </div>
                            <svg class="basket_product_trash" width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M8.9375 28C8.21563 28 7.59744 27.7387 7.08294 27.216C6.56844 26.6933 6.31163 26.0658 6.3125 25.3333V8H6C5.44772 8 5 7.55228 5 7C5 6.44772 5.44772 6 6 6H11.5625V5C11.5625 4.44772 12.0102 4 12.5625 4H18.4375C18.9898 4 19.4375 4.44772 19.4375 5V6H25C25.5523 6 26 6.44772 26 7C26 7.55228 25.5523 8 25 8H24.6875V25.3333C24.6875 26.0667 24.4303 26.6947 23.9158 27.2173C23.4013 27.74 22.7835 28.0009 22.0625 28H8.9375ZM22.7158 8H8.5V26L22.7158 26V8ZM12 21.6667C12 22.219 12.4477 22.6667 13 22.6667C13.5523 22.6667 14 22.219 14 21.6667V11.6667C14 11.1144 13.5523 10.6667 13 10.6667C12.4477 10.6667 12 11.1144 12 11.6667V21.6667ZM17 21.6667C17 22.219 17.4477 22.6667 18 22.6667C18.5523 22.6667 19 22.219 19 21.6667V11.6667C19 11.1144 18.5523 10.6667 18 10.6667C17.4477 10.6667 17 11.1144 17 11.6667V21.6667Z" fill="#454545"/>
                            </svg>
                            <div class="basket_product_count hide">${basket_list.items[i].is_gift ? '' : basket_list['items'][i]['available_count']}</div>
                            <div class="basket_product_add">
                                <svg class="basket_product_minus" width="14" height="2" viewBox="0 0 14 2"
                                    fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M1 1H13" stroke-width="2" stroke-linecap="round" />
                                </svg>
                                </svg>
                                <p class="basket_product_add_text">${basket_list['items'][i]['count']}</p>
                                <svg class="basket_product_plus ${Number(basket_list.items[i].count) >= Number(basket_list.items[i].available_count) ? 'disactive' : ''}" aria-disabled="${Number(basket_list.items[i].count) >= Number(basket_list.items[i].available_count)}" width="14" height="14" viewBox="0 0 14 14" fill="none"
                                    xmlns="http://www.w3.org/2000/svg">
                                    <path d="M7 1V13" stroke-width="2" stroke-linecap="round" />
                                    <path d="M1 7H13" stroke-width="2" stroke-linecap="round" />
                                </svg>
                            </div>
                        </div>
                    </article>
                    `;
        };
        // Quantity controls must be ready before asynchronous delivery-hour loading.
        basketCartManagement(basket_list);
        editCartProductCount(basket_list);

        if (basket_list.methodDelivery) {
            methodDelivery.classList.remove('hide');
            if (!formData.method) {
                formData.method = 'delivery';
            }
            if (!basket_list.methodPickup) {
                changeMethodToDelivery();
            }
        } else {
            methodDelivery.classList.add('hide');
            methodToggle.getElementsByClassName('method')[1].classList.add('method_selected');
            formData.method = 'pickup';
        }

        if (basket_list.methodPickup) {
            methodPickup.classList.remove('hide');
            if (!formData.method) {
                formData.method = 'pickup';
            }
            if (!basket_list.methodDelivery) {
                changeMethodToPickup();
            }
        } else {
            methodPickup.classList.add('hide');
            methodToggle.getElementsByClassName('method')[0].classList.add('method_selected');
            formData.method = 'delivery';
        };

        updateDeliveryAddressFields();
        formShopAdress.innerHTML = basket_list.pickupPointTitle + ' - ' + basket_list.pickupPointAddress;

        function createInputs(
            addressApartment,
            addressEntrance,
            addressFloor,
            addressDoorphone,
            phoneNumber,
            telegram,
            comment,
            method,
            payment,
            bonuses,
            dayPickup,
            dayDelivery) {
            if (addressApartment) {
                inputApartment.value = addressApartment;
                formData.apartment = addressApartment;
                labelApartment.classList.add('text_active');
            };
            if (addressEntrance) {
                inputEntrance.value = addressEntrance;
                formData.entrance = addressEntrance;
                labelEntrance.classList.add('text_active');
            };
            if (addressFloor) {
                inputFloor.value = addressFloor;
                formData.floor = addressFloor;
                labelFloor.classList.add('text_active');
            };
            if (addressDoorphone) {
                inputDoorphone.value = addressDoorphone;
                formData.doorphone = addressDoorphone;
                labelDoorphone.classList.add('text_active');
            };
            if (phoneNumber) {
                inputPhone.value = phoneNumber;
                formData.phone = phoneNumber;
                labelPhone.classList.add('text_active');
            };
            if (telegram) {
                inputTelegram.value = telegram;
                formData.telegram = telegram;
                labelTelegram.classList.add('text_active');
            };
            if (comment) {
                textareaComment.value = comment;
                formData.comment = comment;
                labelComment.classList.add('text_active');
            };
            if (method) {
                if (method === 'pickup') {
                    methodPickup.classList.add('method_selected');
                    methodDelivery.classList.remove('method_selected');
                } else if (method === 'delivery') {
                    methodPickup.classList.remove('method_selected');
                    methodDelivery.classList.add('method_selected');
                };
            } else {
                methodPickup.classList.remove('method_selected');
                methodDelivery.classList.add('method_selected');
                formData.method = 'delivery';
            }
            formData.payment = payment;
            updateDeliveryPaymentOptions();
            if (bonuses !== null) {
                if (bonuses) {
                    bonusesOn.classList.remove('hide');
                    bonusesOff.classList.add('hide');
                } else {
                    bonusesOn.classList.add('hide');
                    bonusesOff.classList.remove('hide');
                }
            } else {
                bonusesOn.classList.add('hide');
                bonusesOff.classList.remove('hide');
                formData.bonuses = false;
            };
            if (dayPickup) {
                dateFormDayTextPickup.textContent = dayPickup;
            };
            if (dayDelivery) {
                dateFormDayTextDelivery.textContent = dayDelivery;
            };
        }

        createInputs(
            formData.apartment ?? basket_list.addressApartment ?? null,
            formData.entrance ?? basket_list.addressEntrance ?? null,
            formData.floor ?? basket_list.addressFloor ?? null,
            formData.doorphone ?? basket_list.addressDoorphone ?? null,
            formData.phone ?? basket_list.phoneNumber ?? null,
            formData.telegram ?? basket_list.inputTelegram ?? user_data.data.nickname ?? null,
            formData.comment ?? null,
            formData.method ?? null,
            formData.payment ?? null,
            formData.bonuses ?? null,
            formData.dayPickup ?? null,
            formData.dayDelivery ?? null
        );

        try {

            if (dateSelectionDelivery.classList.contains('hide')) {
                await createHours(
                    {
                        delivery: basket_list.deliveryHours,
                        pickup: basket_list.workingHours
                    },
                    new Date,
                    formData.icoDateDelivery ?? new Date,
                    'delivery',
                    basket_list.pickupPointId,
                    basket_list.reservationInterval
                );
                if (revision !== basketRenderRevision) return;
            }
            if (dateSelectionPickup.classList.contains('hide')) {
                await createHours(
                    {
                        delivery: basket_list.deliveryHours,
                        pickup: basket_list.workingHours
                    },
                    new Date,
                    formData.icoDatePickup ?? new Date,
                    'pickup',
                    basket_list.pickupPointId,
                    basket_list.reservationInterval
                );
                if (revision !== basketRenderRevision) return;
            }

        } catch (error) {
            console.log(error);
        }
        if (revision !== basketRenderRevision) return;

        const lastDigit = basket_list.countItems % 10;
        const lastTwoDigits = basket_list.countItems % 100;

        if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
            productPriceInfo.textContent = `${basket_list.countItems} товаров`;
        } else if (lastDigit === 1) {
            productPriceInfo.textContent = `${basket_list.countItems} товар`;
        } else if (lastDigit >= 2 && lastDigit <= 4) {
            productPriceInfo.textContent = `${basket_list.countItems} товара`;
        } else {
            productPriceInfo.textContent = `${basket_list.countItems} товаров`;
        }
        productPrice.textContent = `${basket_list.sum} ₽`;
        if (basket_list.balance > basket_list.sum) {
            discount.textContent = `-${basket_list.sum} ₽`;
        } else {
            discount.textContent = `-${basket_list.balance} ₽`;
        }
        if (basket_list.status === 'owner') {
            workerDiscount.textContent = `-${basket_list.sum} ₽`;
            workerDiscountContainer.classList.remove('hide');
        } else if (['admin', 'manager', 'courier', 'senior_courier'].includes(basket_list.status)) {
            workerDiscount.textContent = `-${basket_list.sum - (basket_list.sum * 70 / 100)} ₽`;
            workerDiscountContainer.classList.remove('hide');
        } else {
            workerDiscountContainer.classList.add('hide');
        }

        createPrice();
        orderChecker();

    } else {
        basketCount.classList.add('hide');
        basketAdress.innerHTML = '';

        basket_empty.classList.remove('hide');
        basket_full.classList.add('hide');

        deliveryNotificationContainer.classList.add('hide');
    };
    let result_text_sum = document.getElementsByClassName('result_text_sum')[0];
    result_text_sum.textContent = basket_list['sum'] + ' ₽';
    if (!basket_list.items.length) basketCartManagement(basket_list);
};

async function createHours(intervals, nowDate, date, method, pickupPointId, reservationInterval, timeZone) {

    const renderVersion = ++hourRenderVersions[method];
    try {

        console.log(intervals)

        const workingHours = intervals[method].split('|');

        // Use the point's timezone, not the customer's device timezone.
        const offset = Number(timeZone ?? basketMainList.timeZone ?? 3) * 3600000;
        const localDate = value => new Date(new Date(value).getTime() + offset);
        const midnight = value => {
            const local = localDate(value);
            return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offset);
        };
        nowDate = new Date(Math.floor(nowDate.getTime() / 3600000) * 3600000);
        const dateWithoutTime = midnight(date);
        const nowDateWithoutTime = midnight(nowDate);

        if (method === 'delivery') {
            deliveryCourierAvailabilityReady = false;
            const status = document.getElementById('courierAvailabilityStatus');
            if (status) status.textContent = 'Проверяем доступность курьеров...';
            updateDeliveryPaymentOptions();
        }
        const [stopHours, courierHours] = await Promise.all([
            getAllStopHours(pickupPointId, method),
            method === 'delivery' ? fetchDeliveryCourierHours(pickupPointId) : null
        ]);
        if (renderVersion !== hourRenderVersions[method]) return;
        if (method === 'delivery') {
            deliveryCourierHours = courierHours;
            deliveryCourierPointId = pickupPointId;
            deliveryCourierAvailabilityReady = true;
        }

        let hoursHtml;
        let daysHtml;
        if (method === 'delivery') {
            hoursHtml = hoursDelivery.getElementsByClassName('hour');
            daysHtml = dateSelectionListDelivery.getElementsByClassName('date_selection_item');
        } else {
            hoursHtml = hoursPickup.getElementsByClassName('hour');
            daysHtml = dateSelectionListPickup.getElementsByClassName('date_selection_item');
        }
        for (let i = 0; i < hoursHtml.length;) {
            hoursHtml[0].remove();
        }
        for (let i = 0; i < daysHtml.length;) {
            daysHtml[0].remove();
        }

        let dateList = [];

        for (let i = 0; i <= Math.ceil(reservationInterval / 24); i++) {

            const diffDays = (new Date(nowDateWithoutTime.getTime() + 24 * 60 * 60 * 1000 * i).getTime() - nowDateWithoutTime.getTime()) / (1000 * 60 * 60 * 24);

            let dayOfWeek;

            if (diffDays === 0) dayOfWeek = 'Сегодня';
            else if (diffDays === 1) dayOfWeek = 'Завтра';
            else dayOfWeek = days[localDate(nowDateWithoutTime.getTime() + 86400000 * i).getUTCDay()];

            dateList.push(
                {
                    date: new Date(nowDateWithoutTime.getTime() + 24 * 60 * 60 * 1000 * i).toISOString(),
                    dayOfWeek: dayOfWeek,
                    dayOfMonth: `${localDate(nowDateWithoutTime.getTime() + 86400000 * i).getUTCDate()} ${months[localDate(nowDateWithoutTime.getTime() + 86400000 * i).getUTCMonth()]}`,
                    hours: []
                }
            );

            for (let j = 0; j < workingHours.length; j++) {

                const hoursNum = parseInt(workingHours[j].split('-')[1].split(':')[0]) - parseInt(workingHours[j].split('-')[0].split(':')[0]);

                for (let k = 0; k < hoursNum; k++) {

                    const inlineHour = new Date(nowDateWithoutTime.getTime() + 86400000 * i
                        + (parseInt(workingHours[j].split('-')[0].split(':')[0]) + k) * 3600000);

                    if (
                        parseInt(nowDate.getTime()) > parseInt(inlineHour.getTime() - (method === 'delivery' ? 60 * 60 * 1000 : 0))
                        || parseInt(inlineHour.getTime()) > parseInt(nowDate.getTime() + 60 * 60 * 1000 * reservationInterval)
                    ) continue;

                    let stopHour = false;
                    for (let l = 0; l < stopHours.length; l++) {
                        if (stopHours[l].interval === inlineHour.toISOString()) {
                            stopHour = true;
                            break;
                        }
                    }

                    if (stopHour) continue;

                    dateList[i].hours.push(inlineHour.toISOString());

                }

            }

        }

        console.log(method, dateList)

        let dataFlag = true;

        for (let i = 0; i < dateList.length; i++) {

            if (dateList[i].hours.length === 0) continue;

            let dateSelectionItem = document.createElement('li');
            if (method === 'delivery') {
                dateSelectionListDelivery.append(dateSelectionItem);
            } else if (method === 'pickup') {
                dateSelectionListPickup.append(dateSelectionItem);
            }

            dateSelectionItem.outerHTML = `
                        <li class="date_selection_item" id="day_${method}_${dateList[i].date}">
                            <div class="date_selection_item_container">
                                <p class="day_of_week">${dateList[i].dayOfWeek}</p>
                                <p class="day_of_month">${dateList[i].dayOfMonth}.</p>
                            </div>
                            <svg width="24" height="24" viewBox="0 0 30 30" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <g clip-path="url(#clip0_569_551)">
                                    <path class="date_selection_item_circle"
                                        d="M15 0.5C23.0081 0.5 29.5 6.99187 29.5 15C29.5 23.0081 23.0081 29.5 15 29.5C6.99187 29.5 0.5 23.0081 0.5 15C0.5 6.99187 6.99187 0.5 15 0.5Z"
                                        stroke="#1c1c1c72" />
                                    <circle cx="15" cy="15" r="6" fill="white" />
                                </g>
                                <defs>
                                    <clipPath id="clip0_569_551">
                                        <rect width="30" height="30" fill="white" />
                                    </clipPath>
                                </defs>
                            </svg>
                        </li>
                        `

            if ((new Date(dateList[i].date).getTime() >= new Date(dateWithoutTime.toISOString()).getTime()) && dataFlag) {

                if (method === 'delivery') {
                    dateFormDayTextDelivery.textContent = dateList[i].dayOfWeek.toLowerCase();
                } else {
                    dateFormDayTextPickup.textContent = i >= 2 ? 'в ' + dateList[i].dayOfWeek.toLowerCase() : dateList[i].dayOfWeek.toLowerCase();
                }

                document.getElementById(`day_${method}_${dateList[i].date}`).getElementsByClassName('date_selection_item_circle')[0].classList.add('selected_circle');

                for (let j = 0; j < dateList[i].hours.length; j++) {

                    let activeFlag = '';

                    let hour = document.createElement('li');
                    if (method === 'delivery') {
                        hoursDelivery.append(hour);
                        if (!formData.icoDateDelivery) {
                            formData.icoDateDelivery = dateList[i].hours[j];
                            activeFlag = 'hour_active';
                            dataFlag = false;
                        } else if (dateList[i].hours[j] === formData.icoDateDelivery) {
                            activeFlag = 'hour_active';
                            dataFlag = false;
                        } else if (new Date(dateList[i].hours[j]).getTime() > new Date(formData.icoDateDelivery).getTime() && dataFlag) {
                            formData.icoDateDelivery = dateList[i].hours[j];
                            activeFlag = 'hour_active';
                            dataFlag = false;
                        }
                    } else {
                        hoursPickup.append(hour);
                        if (!formData.icoDatePickup) {
                            formData.icoDatePickup = dateList[i].hours[j];
                            activeFlag = 'hour_active';
                            dataFlag = false;
                        } else if (dateList[i].hours[j] === formData.icoDatePickup) {
                            activeFlag = 'hour_active';
                            dataFlag = false;
                        } else if (new Date(dateList[i].hours[j]).getTime() > new Date(formData.icoDatePickup).getTime() && dataFlag) {
                            formData.icoDatePickup = dateList[i].hours[j];
                            activeFlag = 'hour_active';
                            dataFlag = false;
                        }
                    }

                    hour.outerHTML = `
                            <li class="hour ${activeFlag}" id="hour_${method}_${dateList[i].hours[j]}">
                                <p class="hour_date">${dateList[i].dayOfWeek}</p>
                                <p class="hour_text">${localDate(dateList[i].hours[j]).getUTCHours()}:00-${localDate(dateList[i].hours[j]).getUTCHours() + 1}:00</p>
                                ${method === 'delivery' && !basketMainList.deliveryOnSiteBlocked && !courierHours.has(dateList[i].hours[j]) ? '<small class="hour_prepayment">Предоплата</small>' : ''}
                            </li>
                            `

                }

            }

        }

        if (dataFlag) {
            if (method === 'delivery') formData.icoDateDelivery = null;
            else formData.icoDatePickup = null;
        }
        updateDeliveryPaymentOptions();
        orderChecker();
        choiceTime(intervals, pickupPointId, reservationInterval);
        choiceDate(intervals, pickupPointId, reservationInterval);

    } catch (err) {
        console.log(err);
        if (method === 'delivery' && renderVersion === hourRenderVersions[method]) {
            deliveryCourierAvailabilityReady = false;
            updateDeliveryPaymentOptions();
            orderChecker();
            const status = document.getElementById('courierAvailabilityStatus');
            if (status) status.textContent = 'Не удалось проверить курьеров. Откройте корзину заново.';
        }
    }
}

function getBasketBaseDeliveryPrice() {
    const full = basketMainList.deliveryFullPrice ?? selectedPickupPointData?.delivery_full_price;
    const nearest = basketMainList.deliveryDiscountedPrice ?? selectedPickupPointData?.delivery_discounted_price;
    const useNearest = !userAddress || selectedPickupPointData?.delivery_is_nearest === true;
    return Number((useNearest ? nearest ?? full : full ?? nearest) ?? selectedPickupPointData?.delivery_price ?? 0);
}

function getBasketPricing() {
    const discount = basketMainList.minDiscountSumCheck ? Math.max(0, Number(basketMainList.discountSum ?? 0)) : 0;
    const promo = getAppliedPromo();
    const promoDiscount = promo ? Math.max(0, Number(promo.discount) || 0) : 0;
    const fullDeliveryPrice = promo?.deliveryFree ? 0 :
        Math.max(0, Math.round((getBasketBaseDeliveryPrice() - discount) * 100) / 100);

    let fullPriceData = parseFloat(basketMainList.sum) || 0;
    fullPriceData = Math.max(0, fullPriceData - promoDiscount);

    if (formData.bonuses) {
        const balance = parseFloat(basketMainList.balance) || 0;
        if (balance > fullPriceData) {
            fullPriceData = 0;
        } else {
            fullPriceData = fullPriceData - balance;
        }
    }

    if (basketMainList.status === 'owner') {
        fullPriceData = fullPriceData - fullPriceData;
    } else if (['admin', 'manager', 'courier', 'senior_courier'].includes(basketMainList.status)) {
        fullPriceData = (fullPriceData * 70 / 100);
    }

    const goodsTotal = fullPriceData;
    if (formData.method === 'delivery' || formData.method === null) {
        fullPriceData += fullDeliveryPrice;
    }
    return { promo, promoDiscount, fullDeliveryPrice, goodsTotal, fullPriceData };
}

function createPrice() {
    const { promo, promoDiscount, fullDeliveryPrice, fullPriceData } = getBasketPricing();
    const isStaff = ['owner', 'admin', 'manager', 'courier', 'senior_courier'].includes(basketMainList.status);
    promoForm?.classList.toggle('hide', isStaff);
    deliveryPrice.textContent = fullDeliveryPrice === 0 ? 'Бесплатно' : `${fullDeliveryPrice} ₽`;
    deliveryPriceContainer.classList.toggle('hide', formData.method !== 'delivery');
    fullPrice.textContent = `${fullPriceData} ₽`;

    if (promo) {
        promoDiscountContainer.classList.remove('hide');
        promoDiscount.textContent = promoDiscount > 0 ? `-${promoDiscount} ₽` : 'Бесплатная доставка';
    } else {
        promoDiscountContainer.classList.add('hide');
    }

    if (basketMainList.methodDelivery) {
        console.log(basketMainList);
        deliveryNotificationContainer.classList.remove('hide');
        if (fullDeliveryPrice === 0) {
            deliveryNotificationPrice.textContent = `Доставка бесплатно`;
            deliveryNotificationHint.classList.add('hide');
        } else if (!basketMainList.minDiscountSumCheck &&
            Number(basketMainList.minDiscountSum) > Number(basketMainList.sum) && Number(basketMainList.discountSum) > 0) {
            deliveryNotificationPrice.textContent = `Доставка ${fullDeliveryPrice} ₽`;
            deliveryNotificationHint.textContent = `Ещё ${parseFloat(basketMainList.minDiscountSum) - basketMainList.sum} ₽ и доставка будет ${fullDeliveryPrice - parseFloat(basketMainList.discountSum) <= 0 ? 'бесплатной' : fullDeliveryPrice - parseFloat(basketMainList.discountSum) + ' ₽'}`;
            deliveryNotificationHint.classList.remove('hide');
        } else {
            deliveryNotificationPrice.textContent = `Доставка ${fullDeliveryPrice} ₽`;
            deliveryNotificationHint.classList.add('hide');
        }
    } else {
        deliveryNotificationContainer.classList.add('hide');
    }
    document.dispatchEvent(new Event('shop-pricing-updated'));
}

function orderChecker() {
    if (formData.method == 'delivery' || formData.method === undefined) {
        if (deliveryCourierAvailabilityReady && Number(deliveryCourierPointId) === Number(selectedPickupPointData.id)
            && formData.icoDateDelivery && formData.payment
            && userAddress && formNoDelivery.classList.contains('hide') && (formData.phone && formData.phone.split('').length == 18)) {
            payBut.classList.remove('disactive_but');
            return true;
        } else {
            payBut.classList.add('disactive_but');
            return false;
        }
    } else if (formData.method == 'pickup') {
        if (formData.icoDatePickup && formData.phone && formData.phone.split('').length == 18) {
            payBut.classList.remove('disactive_but');
            return true;
        } else {
            payBut.classList.add('disactive_but');
            return false;
        }
    }
};
