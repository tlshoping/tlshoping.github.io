(() => {
    const api = (name, params) => `https://${apiUrl}/api/V2/${name}?bot_id=${encodeURIComponent(bot_id)}` +
        `&secret_key=${encodeURIComponent(user_data.data.secret_key)}${params ? `&${params}` : ''}`;

    window.mountCatalogImages = () => {
        if (!user_data?.data || user_data.data.status !== 'owner') return;
        const path = document.getElementById('mainPath') || document.querySelector('.path');
        if (!path || path.querySelector('[data-catalog-images]')) return;
        const toolbar = document.createElement('div');
        toolbar.className = 'gift-toolbar';
        toolbar.dataset.catalogImages = 'true';
        toolbar.addEventListener('click', event => event.stopPropagation());
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'gift-button';
        button.textContent = '🖼 Фото каталога';
        button.onclick = () => openCatalogImages();
        toolbar.append(button);
        path.append(toolbar);
    };

    function openCatalogImages() {
        document.getElementById('catalogImages')?.remove();
        const overlay = document.createElement('section');
        overlay.id = 'catalogImages';
        overlay.className = 'gift-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Фото каталога');
        overlay.innerHTML = `<div class="gift-panel">
            <header class="gift-header"><h2>Фото каталога</h2><button type="button" class="gift-button images-close">Закрыть</button></header>
            <p class="gift-hint">Весь каталог выгружается и загружается одним ZIP-файлом с деревом img1000. Загрузка заменяет все фотографии целиком, только если дерево и имена файлов совпадают с выгрузкой. Отсутствующие на сервере картинки пропускаются.</p>
            <p class="gift-status" role="status"></p>
            <section class="gift-section">
                <h3>Выгрузка</h3>
                <button type="button" class="gift-button gift-primary images-export">Выгрузить ZIP</button>
            </section>
            <section class="gift-section">
                <h3>Загрузка</h3>
                <label>Выбрать ZIP-архив<input type="file" class="images-file" accept=".zip,application/zip"></label>
                <button type="button" class="gift-button gift-primary images-import" disabled>Заменить все фотографии</button>
            </section>
        </div>`;
        const previousFocus = document.activeElement;
        const close = () => { overlay.remove(); previousFocus?.focus(); };
        overlay.querySelector('.images-close').onclick = close;
        overlay.addEventListener('keydown', event => {
            if (event.key === 'Escape') close();
        });
        const status = overlay.querySelector('.gift-status');
        const setStatus = (text, error = false) => {
            status.textContent = text;
            status.classList.toggle('gift-error', error);
        };
        const setBusy = busy => {
            overlay.querySelectorAll('button, input').forEach(node => { node.disabled = busy; });
            overlay.querySelector('.images-import').disabled = busy || !overlay.querySelector('.images-file').files.length;
        };

        const exportButton = overlay.querySelector('.images-export');
        const fileInput = overlay.querySelector('.images-file');
        const importButton = overlay.querySelector('.images-import');

        fileInput.onchange = () => {
            importButton.disabled = !fileInput.files.length;
            setStatus('');
        };

        exportButton.onclick = async () => {
            setBusy(true);
            setStatus('Собираю архив…');
            try {
                const url = api('catalog-images');
                const webApp = window.Telegram?.WebApp;
                if (webApp && typeof webApp.downloadFile === 'function') {
                    await webApp.downloadFile({ url, file_name: 'catalog-images.zip' });
                    setStatus('Загрузка запущена. Файл появится в загрузках Telegram.');
                } else {
                    const response = await fetch(url, { shop: { timeout: 900000, deduplicate: false } });
                    if (!response.ok) {
                        const payload = await response.json().catch(() => ({}));
                        throw new Error(payload.error || 'Не удалось выгрузить архив');
                    }
                    const blob = await response.blob();
                    const link = document.createElement('a');
                    link.href = URL.createObjectURL(blob);
                    link.download = 'catalog-images.zip';
                    document.body.append(link);
                    link.click();
                    link.remove();
                    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                    setStatus('Архив выгружен');
                }
            } catch (error) {
                setStatus(error.message, true);
            } finally {
                setBusy(false);
            }
        };

        importButton.onclick = async () => {
            const file = fileInput.files[0];
            if (!file) return;
            if (!confirm('Заменить ВСЕ фотографии каталога на фотографии из этого архива?')) return;
            setBusy(true);
            setStatus('Загружаю и заменяю фотографии…');
            try {
                const response = await fetch(api('catalog-images-import'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/zip' },
                    body: file
                });
                const payload = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(payload.error || 'Не удалось загрузить архив');
                setStatus(`Фотографии заменены: ${payload.count}. Обновите каталог.`);
                fileInput.value = '';
            } catch (error) {
                setStatus(error.message, true);
            } finally {
                setBusy(false);
                importButton.disabled = !fileInput.files.length;
            }
        };

        document.body.append(overlay);
        overlay.querySelector('.images-close').focus();
    }
})();