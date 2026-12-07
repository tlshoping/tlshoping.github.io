

let deliveryCourierHours = new Set();
let deliveryCourierPointId = null;
let deliveryCourierAvailabilityReady = false;
const hourRenderVersions = { delivery: 0, pickup: 0 };

async function fetchDeliveryCourierHours(pickupPointId) {
    const payload = await shopApi('courier-availability', {
            bot_id: bot_id,
            secret_key: secretKey,
            pickup_point_id: pickupPointId
        }, { ttl: 15000, validate: value => Array.isArray(value.data) });
    basketMainList.deliveryOnSiteBlocked = Boolean(payload.deliveryOnSiteBlocked);
    return new Set(payload.data.map(row => new Date(row.interval).toISOString()));
}

function updateDeliveryPaymentOptions() {
    const delivery = formData.method === 'delivery';
    const blocked = Boolean(basketMainList.deliveryOnSiteBlocked);
    const known = deliveryCourierAvailabilityReady
        && Number(deliveryCourierPointId) === Number(selectedPickupPointData.id);
    const hasCourier = delivery && known && deliveryCourierHours.has(formData.icoDateDelivery);
    const onSite = !delivery || (hasCourier && !blocked);
    transfer.classList.toggle('hide', !onSite);
    cash.classList.toggle('hide', !onSite);
    online.classList.toggle('hide', onSite || !known);
    if (onSite) {
        if (!['cash', 'transfer'].includes(formData.payment)) formData.payment = 'transfer';
    } else if (known) {
        formData.payment = 'online';
    }
    transfer.classList.toggle('hour_active', formData.payment === 'transfer');
    cash.classList.toggle('hour_active', formData.payment === 'cash');
    online.classList.toggle('hour_active', formData.payment === 'online');
    const status = document.getElementById('courierAvailabilityStatus');
    if (status) status.classList.toggle('hide', !delivery || known);
    const hint = document.getElementById('deliveryPrepaymentHelp');
    if (hint && (blocked || onSite || !known)) hint.hidden = true;
    const helpButton = document.getElementById('deliveryPrepaymentHelpButton');
    if (helpButton) {
        helpButton.classList.toggle('hide', blocked);
        helpButton.hidden = blocked;
        if (hint?.hidden) helpButton.setAttribute('aria-expanded', 'false');
    }
}

function hideAll(preserveCatalogRequest = false) {
    if (!preserveCatalogRequest) {
        catalogNavigationRevision++;
        loading.classList.add('hide');
    }
    mainPage.classList.add('hide');
    mapPage.classList.add('hide');
    searchMap.classList.add('hide');
    catalogPage.classList.add('hide');
    basketPage.classList.add('hide');
    profilePage.classList.add('hide');
    mainPageBut.classList.remove('active');
    basketBut.classList.remove('active');
    profileBut.classList.remove('active');
    adminBut.classList.remove('active');
    if (document.getElementsByClassName('loading_cart')[0]) {
        document.getElementsByClassName('loading_cart')[0].classList.add('hide');
    }
    for (let i = 0; i < document.getElementsByClassName('loading_cart_change').length; i++) {
        document.getElementsByClassName('loading_cart_change')[i].classList.add('hide');
    };
    for (let i = 0; i < document.getElementsByClassName('cart_category').length; i++) {
        document.getElementsByClassName('cart_category')[i].classList.add('hide');
    };
    cart.classList.add('hide');
    basketEmpty.classList.add('hide');
    basketFull.classList.add('hide');
    basketPath.classList.add('hide');
    formPath.classList.add('hide');
    form.classList.add('hide');
    formContainer.classList.add('hide');
    ordersBody.classList.add('hide');
    ordersPath.classList.add('hide');
    profilePath.classList.add('hide');
    profileBody.classList.add('hide');
    helpPath.classList.add('hide');
    helpBody.classList.add('hide');
    rulesPath.classList.add('hide');
    rulesBody.classList.add('hide');
};

basketEmptyCatalogeBut.addEventListener('click', () => {
    hideAll();
    mainPageBut.classList.add('active');
    mainPage.classList.remove('hide');
});

mainPageBut.addEventListener('click', () => {
    hideAll();
    mainPageBut.classList.add('active');
    mainPage.classList.remove('hide');
});

basketBut.addEventListener('click', () => {
    if (!basketMainList?.items) {
        showShopNotice('Корзина ещё не загружена.', () => get_basket());
        return;
    }
    hideAll();
    basketBut.classList.add('active');
    basketPage.classList.remove('hide');
    basketPath.classList.remove('hide');
    console.log(basketMainList);
    if (basketMainList.items.length > 0) {
        basketFull.classList.remove('hide');
    } else {
        basketEmpty.classList.remove('hide');
        basketAdress.innerHTML = '';
    };
});

profileBut.addEventListener('click', () => {
    if (!user_data?.data?.id) {
        showShopNotice('Профиль ещё не загружен.', startShop);
        return;
    }
    hideAll();
    profileBut.classList.add('active');
    profilePage.classList.remove('hide');
    profilePath.classList.remove('hide');
    profileBody.classList.remove('hide');
});

adminBut.addEventListener('click', async () => {
    try { await ShopModules.staff(user_data?.data?.status); }
    catch (error) { showShopFailure(error, () => ShopModules.staff(user_data?.data?.status)); return; }
    hideAll();
    adminBut.classList.add('active');
    adminPage.classList.remove('hide');
});

let catalogNavigationRevision = 0;
function openPickupPointCatalog(pickupPointsList) {
    let pickupElementsList = document.getElementsByClassName('pickup');
    for (let i = 0; i < pickupElementsList.length; i++) {
        const newElement = pickupElementsList[i].cloneNode(true);
        pickupElementsList[i].parentNode.replaceChild(newElement, pickupElementsList[i]);
        const openPoint = async () => {
            const revision = ++catalogNavigationRevision;
            try {
                if (!user_data?.data?.secret_key) {
                    showShopNotice('Не удалось загрузить профиль.', startShop);
                    return;
                }
                loading.classList.remove('hide');
                const [catalogJson] = await Promise.all([
                    getCatalog(pickupPointsList[i]), ShopModules.staff(user_data.data.status)
                ]);
                if (revision !== catalogNavigationRevision) return;
                let category_list = document.getElementsByClassName('category_list')[0];
                let cart_category = document.getElementsByClassName('cart_category');
                let cart_product = document.getElementsByClassName('cart_product');
                let add_cart = document.getElementsByClassName('add_cart');
                let path = document.getElementsByClassName('path')[0];
                let mainPath = document.getElementById('mainPath');
                if (path) {
                    path.remove();
                };
                if (mainPath) {
                    mainPath.remove();
                };
                if (category_list) {
                    category_list.remove();
                }
                for (let i = 0; i < cart_category.length;) {
                    cart_category[0].remove();
                };
                for (let i = 0; i < cart_product.length;) {
                    cart_product[0].remove();
                };
                for (let i = 0; i < add_cart.length;) {
                    add_cart[0].remove();
                };

                create_categories(await catalogJson, 0, '', '', pickupPointsList[i]);

                hideAll(true);
                catalogPage.classList.remove('hide');
                mainPageBut.classList.add('active');
            }
            catch (error) {
                if (revision === catalogNavigationRevision) showShopFailure(error, openPoint, 'Не удалось загрузить каталог. Предыдущий экран сохранён.');
            } finally {
                if (revision === catalogNavigationRevision) loading.classList.add('hide');
            }
        };
        newElement.addEventListener('click', openPoint);
    };
}

function openMapPage() {
    mapPage.classList.remove('hide');
    ensureMapInitialized().catch(error => showShopFailure(error, openMapPage,
        'Карта сейчас недоступна. Магазины можно выбрать в каталоге.'));
}

addressNotificationSelect.addEventListener('click', () => {
    hideAll();
    addressNotification.classList.remove('show');
    openMapPage();
    mainPageBut.classList.add('active');
});

addressQuestionNo.addEventListener('click', () => {
    hideAll();
    addressQuestion.classList.remove('show');
    openMapPage();
    mainPageBut.classList.add('active');
});

addressHeader.addEventListener('click', () => {
    hideAll();
    openMapPage();
    mainPageBut.classList.add('active');
});

const deliveryAddressPrompt = document.getElementById('deliveryAddressPrompt');

function openDeliveryAddressMap() {
    hideAll();
    openMapPage();
    mainPageBut.classList.add('active');
    formUserAdress.classList.remove('incorrect_text');
    formAdressEdit.classList.remove('incorrect_svg');
}

formAdressEdit.addEventListener('click', openDeliveryAddressMap);
deliveryAddressPrompt.addEventListener('click', openDeliveryAddressMap);

addressNotificationLater.addEventListener('click', () => {
    addressNotification.classList.remove('show');
});

addressQuestionYes.addEventListener('click', () => {
    addressQuestion.classList.remove('show');
});

closeMapBut.addEventListener('click', () => {
    hideAll();
    mainPage.classList.remove('hide');
    mainPageBut.classList.add('active');
});

searchMapBut.addEventListener('click', () => {
    hideAll();
    searchMap.classList.remove('hide');
    mainPageBut.classList.add('active');
});

mapSelectAdress.addEventListener('click', () => {
    hideAll();
    mainPage.classList.remove('hide');
    mainPageBut.classList.add('active');
});

closeSearchMapBut.addEventListener('click', () => {
    hideAll();
    openMapPage();
    mainPageBut.classList.add('active');
});

function backToMainPage() { //Назад в категорию
    mainPath.addEventListener('click', () => {
        let category_list = document.getElementsByClassName('category_list')[0];
        let cart_category = document.getElementsByClassName('cart_category');
        let cart_product = document.getElementsByClassName('cart_product');
        let add_cart = document.getElementsByClassName('add_cart');
        mainPath.remove();
        category_list.remove();
        for (let i = 0; i < cart_category.length;) {
            cart_category[0].remove();
        };
        for (let i = 0; i < cart_product.length;) {
            cart_product[0].remove();
        };
        for (let i = 0; i < add_cart.length;) {
            add_cart[0].remove();
        };
        hideAll();
        mainPage.classList.remove('hide');
        mainPageBut.classList.add('active');
    });
};

function openCheckoutForm() {
    hideAll();
    formPath.classList.remove('hide');
    form.classList.remove('hide');
    basketBut.classList.add('active');
    formContainer.classList.remove('hide');
}

resultBut.addEventListener('click', () => {
    if (typeof window.openCartUpsell === 'function' && basketMainList?.pickupPointId) {
        window.openCartUpsell(openCheckoutForm);
    } else {
        openCheckoutForm();
    }
});

formPath.addEventListener('click', () => {
    hideAll();
    basketPage.classList.remove('hide');
    basketPath.classList.remove('hide');
    basketFull.classList.remove('hide');
    basketBut.classList.add('active');
});

function updateDeliveryAddressFields() {
    const delivery = formData.method === 'delivery';
    const pickup = formData.method === 'pickup';
    const hasAddress = Boolean(userAddress);
    const showDetails = delivery && hasAddress;
    formUserAdress.textContent = userAddress || '';
    formAdressDiscription.classList.toggle('hide', !pickup);
    formShopAdress.classList.toggle('hide', !pickup);
    formUserAdress.classList.toggle('hide', !showDetails);
    formAdressEdit.classList.toggle('hide', !showDetails);
    fullAdressForm.classList.toggle('hide', !showDetails);
    formComment.classList.toggle('hide', !showDetails);
    deliveryAddressPrompt.classList.toggle('hide', !delivery || hasAddress);
}

function changeMethodToDelivery() {
    methodDelivery.classList.add('method_selected');
    methodPickup.classList.remove('method_selected');
    dateDeliveryForm.classList.remove('hide');
    datePickupForm.classList.add('hide');
    hoursDelivery.classList.remove('hide');
    hoursPickup.classList.add('hide');
    formData.method = 'delivery';
    updateDeliveryAddressFields();
    formNoDelivery.classList.remove('hide_no_delivery');
    deliveryPriceContainer.classList.remove('hide');
    updateDeliveryPaymentOptions();
    createPrice();
    orderChecker();
}

methodDelivery.addEventListener('click', () => {
    changeMethodToDelivery();
})

function changeMethodToPickup() {
    methodDelivery.classList.remove('method_selected');
    methodPickup.classList.add('method_selected');
    dateDeliveryForm.classList.add('hide');
    datePickupForm.classList.remove('hide');
    hoursDelivery.classList.add('hide');
    hoursPickup.classList.remove('hide');
    formData.method = 'pickup';
    updateDeliveryAddressFields();
    formNoDelivery.classList.add('hide_no_delivery');
    updateDeliveryPaymentOptions();
    createPrice();
    orderChecker();
    deliveryPriceContainer.classList.add('hide');
}

methodPickup.addEventListener('click', () => {
    changeMethodToPickup();
})

inputApartment.addEventListener('focus', updateApartment);
inputApartment.addEventListener('blur', updateApartment);
inputApartment.addEventListener('input', updateApartment);

function updateApartment() {
    if (inputApartment.value || document.activeElement === inputApartment) {
        labelApartment.classList.add('text_active');
        inputApartment.classList.add('input_active');
    } else {
        labelApartment.classList.remove('text_active');
        inputApartment.classList.remove('input_active');
    }
    if (document.activeElement === inputApartment) {
        inputApartment.classList.add('input_active');
    } else {
        inputApartment.classList.remove('input_active');
    }
    formData.apartment = inputApartment.value;
}

inputEntrance.addEventListener('focus', updateEntrance);
inputEntrance.addEventListener('blur', updateEntrance);
inputEntrance.addEventListener('input', updateEntrance);

function updateEntrance() {
    if (inputEntrance.value || document.activeElement === inputEntrance) {
        labelEntrance.classList.add('text_active');
    } else {
        labelEntrance.classList.remove('text_active');
    }
    if (document.activeElement === inputEntrance) {
        inputEntrance.classList.add('input_active');
    } else {
        inputEntrance.classList.remove('input_active');
    }
    formData.entrance = inputEntrance.value;
}

inputFloor.addEventListener('focus', updateFloor);
inputFloor.addEventListener('blur', updateFloor);
inputFloor.addEventListener('input', updateFloor);

function updateFloor() {
    if (inputFloor.value || document.activeElement === inputFloor) {
        labelFloor.classList.add('text_active');
    } else {
        labelFloor.classList.remove('text_active');
    }
    if (document.activeElement === inputFloor) {
        inputFloor.classList.add('input_active');
    } else {
        inputFloor.classList.remove('input_active');
    }
    formData.floor = inputFloor.value;
}

inputDoorphone.addEventListener('focus', updateDoorphone);
inputDoorphone.addEventListener('blur', updateDoorphone);
inputDoorphone.addEventListener('input', updateDoorphone);

function updateDoorphone() {
    if (inputDoorphone.value || document.activeElement === inputDoorphone) {
        labelDoorphone.classList.add('text_active');
    } else {
        labelDoorphone.classList.remove('text_active');
    }
    if (document.activeElement === inputDoorphone) {
        inputDoorphone.classList.add('input_active');
    } else {
        inputDoorphone.classList.remove('input_active');
    }
    formData.doorphone = inputDoorphone.value;
}

textareaComment.addEventListener('focus', updateComment);
textareaComment.addEventListener('blur', updateComment);
textareaComment.addEventListener('input', updateComment);

function updateComment() {
    if (textareaComment.value || document.activeElement === textareaComment) {
        labelComment.classList.add('text_active');
    } else {
        labelComment.classList.remove('text_active');
    }
    if (document.activeElement === textareaComment) {
        textareaComment.classList.add('input_active');
    } else {
        textareaComment.classList.remove('input_active');
    }
    formData.comment = textareaComment.value;
}

inputPhone.addEventListener('focus', updatePhone);
inputPhone.addEventListener('blur', updatePhone);
inputPhone.addEventListener('input', updatePhone);

function updatePhone() {
    if (inputPhone.value || document.activeElement === inputPhone) {
        labelPhone.classList.add('text_active');
    } else {
        labelPhone.classList.remove('text_active');
    }
    if (document.activeElement === inputPhone) {
        inputPhone.classList.add('input_active');
    } else {
        inputPhone.classList.remove('input_active');
    }
}

// Добавляем +7 при фокусе
inputPhone.addEventListener('focus', () => {
    if (!inputPhone.value.startsWith('+7')) {
        inputPhone.value = '+7' + inputPhone.value;
    }
});

// Запрещаем удаление +7
inputPhone.addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && inputPhone.selectionStart <= 2) {
        e.preventDefault();
    }
});

// Валидация ввода
inputPhone.addEventListener('input', (e) => {
    // Удаляем все нецифровые символы
    let value = e.target.value.replace(/\D/g, '');

    // Оставляем только цифры после +7
    if (value.startsWith('7')) {
        value = value.substring(1);
    }
    value = value.substring(0, 10);

    // Форматируем номер
    let formattedValue = '+7';
    if (value.length > 0) {
        formattedValue += ' (' + value.substring(0, 3);
    }
    if (value.length > 3) {
        formattedValue += ') ' + value.substring(3, 6);
    }
    if (value.length > 6) {
        formattedValue += '-' + value.substring(6, 8);
    }
    if (value.length > 8) {
        formattedValue += '-' + value.substring(8, 10);
    }

    e.target.value = formattedValue;

    // Проверяем валидность
    if (value.length < 10) {
        e.target.classList.add('input_incorrect');
    } else {
        e.target.classList.remove('input_incorrect');
    }
    formData.phone = inputPhone.value;
    orderChecker();
});

// Запрещаем вставку невалидных данных
inputPhone.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text');
    const numbers = text.replace(/\D/g, '');
    if (numbers.length > 0) {
        inputPhone.value = '+7' + numbers.substring(0, 10);
    }
});

inputTelegram.addEventListener('focus', updateTelegram);
inputTelegram.addEventListener('blur', updateTelegram);
inputTelegram.addEventListener('input', updateTelegram);

function updateTelegram() {
    if (inputTelegram.value || document.activeElement === inputTelegram) {
        labelTelegram.classList.add('text_active');
    } else {
        labelTelegram.classList.remove('text_active');
    }
    if (document.activeElement === inputTelegram) {
        inputTelegram.classList.add('input_active');
    } else {
        inputTelegram.classList.remove('input_active');
    }
    formData.telegram = inputTelegram.value;
}

dateDeliveryForm.addEventListener('click', () => {
    dateSelectionDelivery.classList.remove('hide');
})

datePickupForm.addEventListener('click', () => {
    dateSelectionPickup.classList.remove('hide');
})

dateSelectionDelivery.addEventListener('click', function (event) {
    if (dateSelectionContainerDelivery.contains(event.target)) {
        return; // Игнорируем клик внутри контейнера
    }

    dateSelectionDelivery.classList.add('hide');
});

dateSelectionPickup.addEventListener('click', function (event) {
    if (dateSelectionContainerPickup.contains(event.target)) {
        return; // Игнорируем клик внутри контейнера
    }

    dateSelectionPickup.classList.add('hide');
});

closeDateSelectionDelivery.addEventListener('click', () => {
    dateSelectionDelivery.classList.add('hide');
})

closeDateSelectionPickup.addEventListener('click', () => {
    dateSelectionPickup.classList.add('hide');
})

promoCodeInput.addEventListener('input', () => {
    if (!appliedPromoCode) {
        promoCodeApply.classList.toggle('disactive', !promoCodeInput.value.trim());
    }
    promoCodeError.classList.add('hide');
    promoCodeInput.classList.remove('input_incorrect');
});

promoCodeApply.addEventListener('click', () => {
    applyPromoCode(promoCodeInput.value);
});

bonusesContainer.addEventListener('click', () => {
    if (bonusesOff.classList.contains('hide')) {
        bonusesOff.classList.remove('hide');
        bonusesOn.classList.add('hide');
        discountContainer.classList.add('hide');
        formData.bonuses = false;
    } else if (bonusesOn.classList.contains('hide')) {
        bonusesOff.classList.add('hide');
        bonusesOn.classList.remove('hide');
        discountContainer.classList.remove('hide');
        formData.bonuses = true;
    }
    createPrice();
    if (methodPickup.classList.contains('method_selected')) {
        deliveryPriceContainer.classList.add('hide');
    }
})

let currentHandlersTime = [];

async function choiceTime(intervals, pickupPointId, reservationInterval) {
    // Удаляем старые обработчики
    currentHandlersTime.forEach(handler => {
        handler.element.removeEventListener('click', handler.listener);
    });
    currentHandlersTime = [];

    const hoursHtml = document.getElementsByClassName('hour');

    for (let i = 0; i < hoursHtml.length; i++) {
        const clickHandler = () => {
            if (hoursHtml[i].id.split('_')[1] === 'delivery') {
                formData.icoDateDelivery = hoursHtml[i].id.split('_')[2];
                updateDeliveryPaymentOptions();
                console.log(2);
                createHours(intervals, new Date(), formData.icoDateDelivery, 'delivery', pickupPointId, reservationInterval);
            } else if (hoursHtml[i].id.split('_')[1] === 'pickup') {
                formData.icoDatePickup = hoursHtml[i].id.split('_')[2];
                console.log(1);
                createHours(intervals, new Date(), formData.icoDatePickup, 'pickup', pickupPointId, reservationInterval);
            }
        };

        hoursHtml[i].addEventListener('click', clickHandler);
        
        // Сохраняем ссылки на обработчики для последующего удаления
        currentHandlersTime.push({
            element: hoursHtml[i],
            listener: clickHandler
        });
    }
}

transfer.addEventListener('click', () => {
    if (transfer.classList.contains('hide')) return;
    cash.classList.remove('hour_active');
    transfer.classList.add('hour_active');
    online.classList.remove('hour_active');
    formData.payment = 'transfer';
})

cash.addEventListener('click', () => {
    if (cash.classList.contains('hide')) return;
    cash.classList.add('hour_active');
    transfer.classList.remove('hour_active');
    online.classList.remove('hour_active');
    formData.payment = 'cash';
})

online.addEventListener('click', () => {
    if (online.classList.contains('hide')) return;
    cash.classList.remove('hour_active');
    transfer.classList.remove('hour_active');
    online.classList.add('hour_active');
    formData.payment = 'online';
})

document.getElementById('deliveryPrepaymentHelpButton').addEventListener('click', event => {
    event.stopPropagation();
    const hint = document.getElementById('deliveryPrepaymentHelp');
    if (basketMainList.deliveryOnSiteBlocked) {
        hint.hidden = true;
        return;
    }
    hint.hidden = !hint.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!hint.hidden));
});

payBut.addEventListener('click', () => {
    if (orderRequestActive || orderResultUncertain) {
        createOrder();
        return;
    }
    if (formData.method === 'delivery' && (!deliveryCourierAvailabilityReady
        || Number(deliveryCourierPointId) !== Number(selectedPickupPointData.id))) {
        showShopNotice('Не удалось проверить расписание курьеров. Обновите корзину перед оформлением.', async () => {
            ShopNetwork.invalidate();
            await get_basket({ reconcile: true });
        });
        return;
    }
    console.log(formData);
    if (orderChecker()) {
        loading.classList.remove('hide');
        createOrder();
    } else {
        if ((!userAddress || !formNoDelivery.classList.contains('hide')) && formData.method == 'delivery') {
            formPath.scrollIntoView({
                behavior: 'smooth', // плавная прокрутка
                block: 'start'      // выравнивание по верхней границе
            });
            if (!userAddress) {
                deliveryAddressPrompt.focus({ preventScroll: true });
            } else {
                formUserAdress.classList.add('incorrect_text');
                formAdressEdit.classList.add('incorrect_svg');
            }
            return;
        }
        if (!(formData.phone && formData.phone.split('').length == 18)) {
            contactForm.scrollIntoView({
                behavior: 'smooth', // плавная прокрутка
                block: 'start'      // выравнивание по верхней границе
            });
            inputPhone.focus({
                preventScroll: false
            });
            return;
        }
    }
})

let dateHandlers = [];

function choiceDate() {
    // Удаляем старые обработчики
    dateHandlers.forEach(handler => {
        handler.element.removeEventListener('click', handler.listener);
    });
    dateHandlers = [];

    const dateDeliveryHtml = dateSelectionListDelivery.getElementsByClassName('date_selection_item');
    const datePickupHtml = dateSelectionListPickup.getElementsByClassName('date_selection_item');

    // Обработчики для delivery
    for (let i = 0; i < dateDeliveryHtml.length; i++) {
        const clickHandler = () => {
            for (let j = 0; j < dateDeliveryHtml.length; j++) {
                dateDeliveryHtml[j].getElementsByClassName('date_selection_item_circle')[0].classList.remove('selected_circle');
            }
            dateDeliveryHtml[i].getElementsByClassName('date_selection_item_circle')[0].classList.add('selected_circle');
        };

        dateDeliveryHtml[i].addEventListener('click', clickHandler);
        dateHandlers.push({
            element: dateDeliveryHtml[i],
            listener: clickHandler
        });
    }

    // Обработчики для pickup
    for (let i = 0; i < datePickupHtml.length; i++) {
        const clickHandler = () => {
            for (let j = 0; j < datePickupHtml.length; j++) {
                datePickupHtml[j].getElementsByClassName('date_selection_item_circle')[0].classList.remove('selected_circle');
            }
            datePickupHtml[i].getElementsByClassName('date_selection_item_circle')[0].classList.add('selected_circle');
        };

        datePickupHtml[i].addEventListener('click', clickHandler);
        dateHandlers.push({
            element: datePickupHtml[i],
            listener: clickHandler
        });
    }
}

choiceDateDelivery.addEventListener('click', () => {
    const dateDeliveryHtml = dateSelectionListDelivery.getElementsByClassName('date_selection_item');
    dateSelectionDelivery.classList.add('hide');
    for (let i = 0; i < dateDeliveryHtml.length; i++) {
        if (dateDeliveryHtml[i].getElementsByClassName('date_selection_item_circle')[0].classList.contains('selected_circle')) {
            formData.icoDateDelivery = null;
            createHours(
                {
                    delivery: basketMainList.deliveryHours,
                    pickup: basketMainList.workingHours
                },
                new Date,
                dateDeliveryHtml[i].id.split('_')[2],
                'delivery',
                basketMainList.pickupPointId,
                basketMainList.reservationInterval
            );
        }
    }
})

choiceDatePickup.addEventListener('click', () => {
    const datePickupHtml = dateSelectionListPickup.getElementsByClassName('date_selection_item');
    dateSelectionPickup.classList.add('hide');
    for (let i = 0; i < datePickupHtml.length; i++) {
        if (datePickupHtml[i].getElementsByClassName('date_selection_item_circle')[0].classList.contains('selected_circle')) {
            formData.icoDatePickup = null;
            createHours(
                {
                    delivery: basketMainList.deliveryHours,
                    pickup: basketMainList.workingHours
                },
                new Date,
                datePickupHtml[i].id.split('_')[2],
                'pickup',
                basketMainList.pickupPointId,
                basketMainList.reservationInterval
            );
        }
    }
})

ordersBut.addEventListener('click', () => {
    loading.classList.remove('hide');
    hideAll();
    profileBut.classList.add('active');
    profilePage.classList.remove('hide');
    ordersBody.classList.remove('hide');
    ordersPath.classList.remove('hide');
    createOrdersList(1, 10);
})

ordersPath.addEventListener('click', () => {
    hideAll();
    profileBut.classList.add('active');
    profilePage.classList.remove('hide');
    profilePath.classList.remove('hide');
    profileBody.classList.remove('hide');
});

helpBut.addEventListener('click', () => {
    hideAll();
    profileBut.classList.add('active');
    profilePage.classList.remove('hide');
    helpPath.classList.remove('hide');
    helpBody.classList.remove('hide');
});

helpPath.addEventListener('click', () => {
    hideAll();
    profileBut.classList.add('active');
    profilePage.classList.remove('hide');
    profilePath.classList.remove('hide');
    profileBody.classList.remove('hide');
});

rulesBut.addEventListener('click', () => {
    hideAll();
    profileBut.classList.add('active');
    profilePage.classList.remove('hide');
    rulesPath.classList.remove('hide');
    rulesBody.classList.remove('hide');
});

rulesPath.addEventListener('click', () => {
    hideAll();
    profileBut.classList.add('active');
    profilePage.classList.remove('hide');
    profilePath.classList.remove('hide');
    profileBody.classList.remove('hide');
});

// orders_but.addEventListener('click', () => {
//     profile_path.classList.add('hide');
//     profile_body.classList.add('hide');
//     orders_path.classList.remove('hide');
//     orders_body.classList.remove('hide');
//     create_orders_list();
// });
// help_but.addEventListener('click', () => {
//     profile_path.classList.add('hide');
//     profile_body.classList.add('hide');
//     help_path.classList.remove('hide');
//     help_body.classList.remove('hide');
// });
// rules_but.addEventListener('click', () => {
//     profile_path.classList.add('hide');
//     profile_body.classList.add('hide');
//     rules_path.classList.remove('hide');
//     rules_body.classList.remove('hide');
// });
// orders_path.addEventListener('click', () => {
//     orders_loading.classList.remove('hide');
//     profile_path.classList.remove('hide');
//     profile_body.classList.remove('hide');
//     orders_path.classList.add('hide');
//     orders_body.classList.add('hide');
//     let order = document.getElementsByClassName('order');
//     while (order[0]) {
//         order[0].remove();
//     }
// });
// help_path.addEventListener('click', () => {
//     profile_path.classList.remove('hide');
//     profile_body.classList.remove('hide');
//     help_path.classList.add('hide');
//     help_body.classList.add('hide');
// });
// rules_path.addEventListener('click', () => {
//     profile_path.classList.remove('hide');
//     profile_body.classList.remove('hide');
//     rules_path.classList.add('hide');
//     rules_body.classList.add('hide');
// });
// result_but.addEventListener('click', () => {
//     basket_path.classList.add('hide');
//     basket_full.classList.add('hide');
//     form_path.classList.remove('hide');
//     form.classList.remove('hide');
//     form_manag();
// });
// form_back.addEventListener('click', () => {
//     basket_path.classList.remove('hide');
//     basket_full.classList.remove('hide');
//     form_path.classList.add('hide');
//     form.classList.add('hide');
// });
