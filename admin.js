function adminConsole() { // Отправить в консоль список товаров
    console.log(common_json_data);
    let product_list = '';
    let product_list_price = 0;
    let product_list_local_price;
    for (let i = 0; i < common_json_data.length; i++) {
        if (common_json_data[i]['is_view'] == true) {
            product_list = product_list + '➖' + common_json_data[i]['title'] + '➖' + '\n';
            for (let j = 0; j < common_json_data[i]['children'].length; j++) {
                if (common_json_data[i]['children'][j]['is_view'] == true) {
                    if (parseInt((common_json_data[i]['children'][j]['price'])) > 0) {
                        product_list_price += parseInt((common_json_data[i]['children'][j]['price'])) * parseFloat(common_json_data[i]['children'][j]['count']);
                        product_list_local_price = parseInt((common_json_data[i]['children'][j]['price'])) * parseFloat(common_json_data[i]['children'][j]['count']);
                        product_list = product_list + '    ' + common_json_data[i]['children'][j]['title'] + ' ' + product_list_local_price;
                    } else {
                        product_list = product_list + '  ➖' + common_json_data[i]['children'][j]['title'] + '➖' + '\n';
                    }
                    for (let k = 0; k < common_json_data[i]['children'][j]['children'].length; k++) {
                        if (common_json_data[i]['children'][j]['children'][k]['is_view'] == true) {
                            product_list_local_price = parseInt((common_json_data[i]['children'][j]['children'][k]['price'])) * parseFloat(common_json_data[i]['children'][j]['children'][k]['count']);;
                            product_list_price += parseInt((common_json_data[i]['children'][j]['children'][k]['price'])) * parseFloat(common_json_data[i]['children'][j]['children'][k]['count']);
                            product_list = product_list + '    ' + common_json_data[i]['children'][j]['children'][k]['title'] + ' ' + product_list_local_price + '\n';
                        };
                    };
                    product_list = product_list + '\n';
                };
            };
            product_list = product_list + '\n';
        };
    };
    console.log(product_list);
    console.log(product_list_price);
};

async function admNotifications(notificationData) {

    const postData = {
        notificationData: notificationData
    };
    let headers = new Headers();
    headers.append('Content-Type', 'application/json');
    try {

        await fetch(`https://${apiUrl}/api/V2/adm-notifications`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(postData),
        })

    } catch (error) {
        console.error('Error:', error);
    }
}

function admAddCategory(pickupPointData) {
    addCategoryPlus.addEventListener('click', () => {
        hideAll();
        cart.classList.remove('hide');
        addCart.classList.remove('hide');
        mainPageBut.classList.add('active');
    });
    cartAdmPath.addEventListener('click', () => {
        hideAll();
        addCart.classList.add('hide');
        catalogPage.classList.remove('hide');
        mainPageBut.classList.add('active');
    })

    let fileInput = document.getElementById('fileInput');
    let cartImgNone = document.getElementsByClassName('cart_img_none')[0];
    let cartAdmImg = document.getElementsByClassName('cart_adm_img')[0];
    let typeCategory = document.getElementsByClassName('type_category')[0];
    let typeProduct = document.getElementsByClassName('type_product')[0];
    let cartNameInput = document.getElementsByClassName('cart_name_input')[0];
    let cartPriceInput = document.getElementsByClassName('cart_price_input')[0];
    let cartDiscriptInput = document.getElementsByClassName('cart_discript_input')[0];
    let saveCategory = document.getElementsByClassName('save_category')[0];
    let imgBase64;

    function addCartCheker() {
        if (typeCategory.classList.contains('choiced')) {
            if (cartNameInput.value != '') {
                saveCategory.classList.remove('disactive_but');
            } else {
                saveCategory.classList.add('disactive_but');
            };
        } else if (typeProduct.classList.contains('choiced')) {
            if (cartNameInput.value != '' && cartPriceInput.value != '') {
                saveCategory.classList.remove('disactive_but');
            } else {
                saveCategory.classList.add('disactive_but');
            };
        };
    };

    fileInput.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function (event) {
                imgBase64 = event.target.result;
                cartAdmImg.src = imgBase64;
                cartAdmImg.classList.remove('hide');
                cartImgNone.classList.add('hide');
            };
            reader.readAsDataURL(file);
        };
        addCartCheker();
    });

    typeCategory.addEventListener('click', () => {
        typeCategory.classList.add('choiced');
        typeProduct.classList.remove('choiced');
        cartPriceInput.classList.add('hide');
        addCartCheker();
    })

    typeProduct.addEventListener('click', () => {
        typeProduct.classList.add('choiced');
        typeCategory.classList.remove('choiced');
        cartPriceInput.classList.remove('hide');
        addCartCheker();
    })

    cartNameInput.addEventListener('input', () => {
        addCartCheker();
    })

    cartDiscriptInput.addEventListener('input', () => {
        addCartCheker();
    })

    cartPriceInput.addEventListener('input', () => {
        addCartCheker();
    })

    saveCategory.addEventListener('click', () => {
        categoryList = document.getElementsByClassName('category_list')[0];
        if (!saveCategory.classList.contains('disactive_but')) {
            if (typeCategory.classList.contains('choiced')) {
                create_category(pickupPointData, 0, 0, cartNameInput.value, categoryList.id, cartDiscriptInput.value, imgBase64);
            } else if (typeProduct.classList.contains('choiced')) {
                create_category(pickupPointData, 0, 7, cartNameInput.value, categoryList.id, cartDiscriptInput.value, imgBase64, 0, cartPriceInput.value);
            };
        }
    });
};

function admChangeCategory(pickupPointData, catalog = []) {
    let cartInfo = document.getElementsByClassName('cart_info_change');
    const cards = new Map(catalog.map(item => [String(item.id),item]));
    for (let i = 0; i < cartInfo.length; i++) {
        let cartAdmImg = document.getElementsByClassName('cart_img_change')[i];
        let cartImgNone = document.getElementsByClassName('cart_img_none_change')[i];
        let fileInput = document.getElementById('fileInput_' + cartInfo[i].id.split('_')[1]);
        let cartNameInput = document.getElementsByClassName('cart_name_input_change')[i];
        let cartDiscriptInput = document.getElementsByClassName('cart_discript_input_change')[i];
        let cartPriceInput = document.getElementsByClassName('cart_price_input_change')[i];
        let saveCategory = document.getElementsByClassName('save_category_change')[i];
        let imgBase64;
        let imageAction;
        const card = cards.get(cartInfo[i].id.split('_')[1]);
        if (card && ['owner','admin','logistician'].includes(user_data.data.status)) {
            const label = document.createElement('label');
            label.className = 'gift-hint';
            label.textContent = 'Какое фото изменить: ';
            imageAction = document.createElement('select');
            imageAction.add(new Option('Общее для всех тем','common'));
            for (const theme of ['TL','Samedy']) {
                const exists = Boolean(card.image_theme_paths?.[theme]?.large);
                imageAction.add(new Option(`${theme}: ${exists?'заменить отдельное фото':'задать отдельное фото'}`,theme));
                if (exists) imageAction.add(new Option(`${theme}: вернуть общее фото`,`reset-${theme}`));
            }
            label.append(imageAction);
            cartInfo[i].prepend(label);
            imageAction.addEventListener('change',() => {
                const action=imageAction.value, reset=action.startsWith('reset-');
                fileInput.disabled=reset;
                if (reset) {
                    fileInput.value='';
                    imgBase64=undefined;
                }
                updateImagePreview();
                addCartCheker();
            });
        }

        function updateImagePreview() {
            const action=imageAction?.value;
            const image=action==='common' || action?.startsWith('reset-') ? card?.image_common :
                (card?.image_theme_paths?.[action]?.large || card?.image_common);
            if (imgBase64 || image) cartAdmImg.src=imgBase64 || url+image;
            cartAdmImg.classList.toggle('hide',!imgBase64 && !image);
            cartImgNone.classList.toggle('hide',Boolean(imgBase64 || image));
        }

        function addCartCheker() {
            const needsImage=['TL','Samedy'].includes(imageAction?.value);
            if (!imgBase64 && (needsImage || fileInput.files.length)) {
                saveCategory.classList.add('disactive_but');
                return;
            }

            if (cartInfo[i].id.split('_')[0] == 'category') {
                if (cartNameInput.value != '') {
                    saveCategory.classList.remove('disactive_but');
                } else {
                    saveCategory.classList.add('disactive_but');
                };
            } else if (cartInfo[i].id.split('_')[0] == 'product') {

                if (cartNameInput.value != '' && cartPriceInput.value != '') {
                    saveCategory.classList.remove('disactive_but');
                } else {
                    saveCategory.classList.add('disactive_but');
                };
            }
        };

        fileInput.addEventListener('change', function (e) {
            imgBase64=undefined;
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function (event) {
                    if (fileInput.files[0]!==file) return;
                    imgBase64 = event.target.result;
                    updateImagePreview();
                    addCartCheker();
                };
                reader.readAsDataURL(file);
            };
            addCartCheker();
        });

        cartNameInput.addEventListener('input', () => {
            addCartCheker();
        })

        cartDiscriptInput.addEventListener('input', () => {
            addCartCheker();
        })

        cartPriceInput.addEventListener('input', () => {
            addCartCheker();
        })

        saveCategory.addEventListener('click', () => {
            categoryList = document.getElementsByClassName('category_list')[0];
            if (!saveCategory.classList.contains('disactive_but')) {
                const action=imageAction?.value;
                if (cartInfo[i].id.split('_')[0] == 'category') {
                    create_category(pickupPointData, cartInfo[i].id.split('_')[1], 0, cartNameInput.value, categoryList.id, cartDiscriptInput.value, imgBase64, undefined, undefined, action);
                } else if (cartInfo[i].id.split('_')[0] == 'product') {
                    create_category(pickupPointData, cartInfo[i].id.split('_')[1], 7, cartNameInput.value, categoryList.id, cartDiscriptInput.value, imgBase64, undefined, cartPriceInput.value, action);
                };
            }
        })
    }
}

const catalogEditsInFlight = new Set();
async function create_category(pickupPointData, id, type, title, category_id, description, img, count, price, imageAction) {
    const key = `${pickupPointData.id}:${id}:${category_id}`;
    if (catalogEditsInFlight.has(key)) return;
    catalogEditsInFlight.add(key);
    const postData = {
        bot_id: bot_id,
        id_raw: id,
        type: type,
        title: title,
        category_id: parseInt(category_id),
        description: description,
        img_file: img,
        image_action: imageAction,
        count: count,
        price: price,
        pickup_point_id: pickupPointData.id,
        secret_key: user_data.data.secret_key
    };
    try {
        const responseData = await shopApi('catalog-edit', postData);
        catalogPage.classList.remove('hide');
        cart.classList.add('hide');
        const targetId = (id == 0) ? responseData.id : id;
        await reload(pickupPointData, category_id);
        scrollToCatalogItem(targetId);
    } catch (error) {
        showShopFailure(error, () => reload(pickupPointData, category_id),
            'Не удалось подтвердить сохранение. Проверьте каталог перед повторным добавлением.');
    } finally { catalogEditsInFlight.delete(key); }
};

function admBulkCategoryPrice(pickupPointData) {
    const bulkPriceSections = document.getElementsByClassName('bulk_price_section');

    for (let i = 0; i < bulkPriceSections.length; i++) {
        const section = bulkPriceSections[i];
        const categoryId = parseInt(section.dataset.categoryId);
        const bulkPriceMode = section.getElementsByClassName('bulk_price_mode')[0];
        const bulkPriceInput = section.getElementsByClassName('bulk_price_input')[0];
        const saveBulkPrice = section.getElementsByClassName('save_bulk_price')[0];
        const saveBulkPriceText = saveBulkPrice.getElementsByClassName('save_category_text')[0];
        const defaultButtonText = saveBulkPriceText.textContent;

        function checkBulkPriceForm() {
            const numericValue = Number(bulkPriceInput.value);

            if (bulkPriceInput.value.trim() !== '' && Number.isFinite(numericValue)) {
                saveBulkPrice.classList.remove('disactive_but');
            } else {
                saveBulkPrice.classList.add('disactive_but');
            }
        }

        bulkPriceInput.addEventListener('input', checkBulkPriceForm);
        bulkPriceMode.addEventListener('change', checkBulkPriceForm);

        saveBulkPrice.addEventListener('click', async () => {
            if (saveBulkPrice.classList.contains('disactive_but')) {
                return;
            }

            const categoryList = document.getElementsByClassName('category_list')[0];
            saveBulkPrice.classList.add('disactive_but');
            saveBulkPriceText.textContent = 'Сохраняю...';

            try {
                const response = await fetch(`https://${apiUrl}/api/V2/category-bulk-price`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        bot_id: bot_id,
                        category_id: categoryId,
                        pickup_point_id: pickupPointData.id,
                        mode: bulkPriceMode.value,
                        value: bulkPriceInput.value,
                        secret_key: user_data.data.secret_key
                    })
                });

                const responseData = await response.json();

                if (!response.ok) {
                    throw new Error(responseData.error || 'Не удалось массово обновить цены');
                }

                catalogPage.classList.remove('hide');
                cart.classList.add('hide');

                await reload(pickupPointData, categoryList.id);
                scrollToCatalogItem(categoryId);
            } catch (error) {
                showShopFailure(error, null, 'Не удалось подтвердить обновление цен. Проверьте каталог перед повторным изменением.');
            } finally {
                saveBulkPriceText.textContent = defaultButtonText;
                checkBulkPriceForm();
            }
        });
    }
}

function admBulkCategoryDescription(pickupPointData) {
    const bulkDescriptionSections = document.getElementsByClassName('bulk_description_section');

    for (let i = 0; i < bulkDescriptionSections.length; i++) {
        const section = bulkDescriptionSections[i];
        const categoryId = parseInt(section.dataset.categoryId);
        const bulkDescriptionInput = section.getElementsByClassName('bulk_description_input')[0];
        const saveBulkDescription = section.getElementsByClassName('save_bulk_description')[0];
        const saveBulkDescriptionText = saveBulkDescription.getElementsByClassName('save_category_text')[0];
        const defaultButtonText = saveBulkDescriptionText.textContent;

        function checkBulkDescriptionForm() {
            if (bulkDescriptionInput.value.trim() !== '') {
                saveBulkDescription.classList.remove('disactive_but');
            } else {
                saveBulkDescription.classList.add('disactive_but');
            }
        }

        bulkDescriptionInput.addEventListener('input', checkBulkDescriptionForm);

        saveBulkDescription.addEventListener('click', async () => {
            if (saveBulkDescription.classList.contains('disactive_but')) {
                return;
            }

            const categoryList = document.getElementsByClassName('category_list')[0];
            saveBulkDescription.classList.add('disactive_but');
            saveBulkDescriptionText.textContent = 'Сохраняю...';

            try {
                const response = await fetch(`https://${apiUrl}/api/V2/category-bulk-description`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        bot_id: bot_id,
                        category_id: categoryId,
                        pickup_point_id: pickupPointData.id,
                        description: bulkDescriptionInput.value.trim(),
                        secret_key: user_data.data.secret_key
                    })
                });

                const responseData = await response.json();

                if (!response.ok) {
                    throw new Error(responseData.error || 'Не удалось массово обновить описания');
                }

                catalogPage.classList.remove('hide');
                cart.classList.add('hide');

                await reload(pickupPointData, categoryList.id);
                scrollToCatalogItem(categoryId);
            } catch (error) {
                showShopFailure(error, null, 'Не удалось подтвердить обновление описаний. Проверьте каталог перед повторным изменением.');
            } finally {
                saveBulkDescriptionText.textContent = defaultButtonText;
                checkBulkDescriptionForm();
            }
        });
    }
}

function admManageCategory(pickupPointData) {
    let categoryList = document.getElementsByClassName('category_list')[0];
    let category = document.getElementsByClassName('category');
    let product = document.getElementsByClassName('product');
    for (let i = 0; i < category.length; i++) {
        let removeCategory = category[i].getElementsByClassName('remove_category_svg')[0];
        let showCategory = category[i].getElementsByClassName('show_category_svg')[0];
        let hideCategory = category[i].getElementsByClassName('hide_category_svg')[0];
        let duplicateCategory = category[i].getElementsByClassName('duplicate_category_svg')[0];

        removeCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            if (!confirm('Точно удалить эту категорию?')) {
                return;
            }
            category_manage(category[i].id, 'remove', pickupPointData, categoryList.id);
        })
        showCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            category_manage(category[i].id, 'hide', pickupPointData, categoryList.id);
        })
        hideCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            category_manage(category[i].id, 'hide', pickupPointData, categoryList.id);
        })
        duplicateCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            category_manage(category[i].id, 'duplicate', pickupPointData, categoryList.id);
        })
    }
    for (let i = 0; i < product.length; i++) {
        let removeCategory = product[i].getElementsByClassName('remove_category_svg')[0];
        let showCategory = product[i].getElementsByClassName('show_category_svg')[0];
        let hideCategory = product[i].getElementsByClassName('hide_category_svg')[0];
        let duplicateCategory = product[i].getElementsByClassName('duplicate_category_svg')[0];

        removeCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            if (!confirm('Точно удалить этот товар?')) {
                return;
            }
            category_manage(product[i].id, 'remove', pickupPointData, categoryList.id);
        })
        showCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            category_manage(product[i].id, 'hide', pickupPointData, categoryList.id);
        })
        hideCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            category_manage(product[i].id, 'hide', pickupPointData, categoryList.id);
        })
        duplicateCategory.addEventListener('click', (event) => {
            event.stopPropagation();
            category_manage(product[i].id, 'duplicate', pickupPointData, categoryList.id);
        })
    }
};

function category_manage(id, type, pickupPointData, categoryId) {
    const postData = {
        bot_id: bot_id,
        id: id,
        type: type,
        pickupPointId: pickupPointData.id,
        secret_key: user_data.data.secret_key
    };
    let myHeaders = new Headers();
    myHeaders.append('Content-Type', 'application/json');
    fetch(`https://${apiUrl}/api/V2/category_manage`, {
        method: 'POST',
        headers: myHeaders,
        body: JSON.stringify(postData),
    }).then(() => reload(pickupPointData, categoryId))
        .catch(error => showShopFailure(error, () => reload(pickupPointData, categoryId),
            'Не удалось подтвердить изменение. Обновите каталог для проверки.'));
};

function admin_activate(url, value) {
    const post_promocodeData = {
        bot_id: 0,
        id: value,
        user_id: value,
        is_back_cart: true
    };
    let my_promocodeHeaders = new Headers();
    my_promocodeHeaders.append('Content-Type', 'application/json');

    // Возвращаем промис с данными
    return fetch(url, {
        method: 'POST',
        headers: my_promocodeHeaders,
        body: JSON.stringify(post_promocodeData),
    })
        .then((promocode_data) => promocode_data.json())
        .then((json_promocode_data) => {
            return json_promocode_data; // Возвращаем данные
        })
        .catch((error) => {
            console.error('Ошибка при запросе:', error);
            return { result: false }; // Возвращаем объект с result: false в случае ошибки
        });
};
