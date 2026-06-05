(() => {
      const STORAGE_KEY = 'calculadoraCostosSinIgv.historial.v1';
      const THEME_KEY = 'calculadoraCostosSinIgv.theme';
      const TAX_RATE = 0.18;
      const TOLERANCE = 0.05;

      const el = {
        form: document.getElementById('calculatorForm'),
        productName: document.getElementById('productName'),
        quantity: document.getElementById('quantity'),
        unitPrice: document.getElementById('unitPrice'),
        lineTotal: document.getElementById('lineTotal'),
        subtotalNet: document.getElementById('subtotalNet'),
        taxType: document.getElementById('taxType'),
        currency: document.getElementById('currency'),
        exchangeRate: document.getElementById('exchangeRate'),
        exchangeRateGroup: document.getElementById('exchangeRateGroup'),
        calcType: document.getElementById('calcType'),
        conversionType: document.getElementById('conversionType'),
        conversionFields: document.getElementById('conversionFields'),
        majorUnit: document.getElementById('majorUnit'),
        minorUnit: document.getElementById('minorUnit'),
        conversionFactor: document.getElementById('conversionFactor'),
        unitPriceBadge: document.getElementById('unitPriceBadge'),
        lineTotalBadge: document.getElementById('lineTotalBadge'),
        subtotalBadge: document.getElementById('subtotalBadge'),
        clearFormButton: document.getElementById('clearFormButton'),
        resultsCard: document.getElementById('resultsCard'),
        historyRows: document.getElementById('historyRows'),
        historyCount: document.getElementById('historyCount'),
        searchHistory: document.getElementById('searchHistory'),
        productFilter: document.getElementById('productFilter'),
        currencyFilter: document.getElementById('currencyFilter'),
        conversionFilter: document.getElementById('conversionFilter'),
        taxFilter: document.getElementById('taxFilter'),
        clearHistoryButton: document.getElementById('clearHistoryButton'),
        exportCsvButton: document.getElementById('exportCsvButton'),
        exportJsonButton: document.getElementById('exportJsonButton'),
        importJsonButton: document.getElementById('importJsonButton'),
        importJsonInput: document.getElementById('importJsonInput'),
        themeToggle: document.getElementById('themeToggle'),
        themeIcon: document.getElementById('themeIcon'),
        themeLabel: document.getElementById('themeLabel')
      };

      let currentResult = null;

      function parseDecimal(value) {
        let raw = String(value ?? '').trim();
        if (!raw) return NaN;

        raw = raw.replace(/\s+/g, '');
        const lastComma = raw.lastIndexOf(',');
        const lastDot = raw.lastIndexOf('.');

        if (lastComma > -1 && lastDot > -1) {
          const decimalSeparator = lastComma > lastDot ? ',' : '.';
          const thousandsSeparator = decimalSeparator === ',' ? '.' : ',';
          raw = raw
            .replace(new RegExp('\\' + thousandsSeparator, 'g'), '')
            .replace(decimalSeparator, '.');
        } else if (lastComma > -1) {
          const parts = raw.split(',');
          raw = parts.length > 2
            ? parts.slice(0, -1).join('') + '.' + parts[parts.length - 1]
            : raw.replace(',', '.');
        } else if ((raw.match(/\./g) || []).length > 1) {
          const parts = raw.split('.');
          raw = parts.slice(0, -1).join('') + '.' + parts[parts.length - 1];
        }

        raw = raw.replace(/[^\d.-]/g, '');
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : NaN;
      }

      function optionalNumber(input) {
        return input.value.trim() === '' ? null : parseDecimal(input.value);
      }

      function formatNumber(value, decimals = 2) {
        return Number(value || 0).toLocaleString('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        });
      }

      function money(value, currency, decimals = 2) {
        const symbol = currency === 'USD' ? '$' : 'S/';
        return `${symbol} ${formatNumber(value, decimals)}`;
      }

      function quantityText(value, unit) {
        const suffix = unit ? ` ${unit}` : '';
        return `${formatNumber(value, 4).replace(/\.?0+$/, '')}${suffix}`;
      }

      function escapeHtml(value) {
        return String(value ?? '')
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('"', '&quot;')
          .replaceAll("'", '&#039;');
      }

      function normalizeText(value) {
        return String(value ?? '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      }

      function showAlert(options) {
        if (window.Swal) {
          return Swal.fire(options);
        }

        const message = `${options.title || ''}\n${options.text || options.html || ''}`.trim();
        if (options.showCancelButton) {
          return Promise.resolve({ isConfirmed: window.confirm(message) });
        }

        window.alert(message);
        return Promise.resolve({ isConfirmed: true });
      }

      function toast(icon, title) {
        if (window.Swal) {
          return Swal.fire({
            toast: true,
            icon,
            title,
            position: 'top-end',
            showConfirmButton: false,
            timer: 1900,
            timerProgressBar: true
          });
        }
        return Promise.resolve();
      }

      function setBadgeState(badge, active) {
        badge.textContent = active ? 'Usado' : 'Opcional';
        badge.className = active
          ? 'mini-badge bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200'
          : 'mini-badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
      }

      function updateFormState() {
        el.exchangeRateGroup.classList.toggle('hidden', el.currency.value !== 'USD');
        el.conversionFields.classList.toggle('hidden', el.conversionType.value !== 'fraction');

        setBadgeState(el.unitPriceBadge, el.calcType.value === 'unitGross');
        setBadgeState(el.lineTotalBadge, el.calcType.value === 'totalGross');
        setBadgeState(el.subtotalBadge, el.calcType.value === 'subtotalNet');
      }

      function getLabels() {
        return {
          tax: el.taxType.value === 'taxed' ? 'Gravado 18% IGV' : 'Exonerado 0%',
          taxShort: el.taxType.value === 'taxed' ? 'Gravado' : 'Exonerado',
          currency: el.currency.value === 'USD' ? 'DÃ³lares USD' : 'Soles PEN',
          calc: {
            unitGross: 'Desde precio unitario con IGV',
            totalGross: 'Desde total de lÃ­nea con IGV',
            subtotalNet: 'Desde subtotal sin IGV'
          }[el.calcType.value],
          conversion: el.conversionType.value === 'fraction'
            ? 'ConversiÃ³n de unidad / fraccionamiento'
            : 'ConversiÃ³n normal, sin fraccionamiento'
        };
      }

      function validateAndCalculate() {
        const errors = [];
        const labels = getLabels();
        const productName = el.productName.value.trim() || 'Producto sin nombre';
        const physicalQuantity = parseDecimal(el.quantity.value);
        const unitPrice = optionalNumber(el.unitPrice);
        const lineTotal = optionalNumber(el.lineTotal);
        const subtotalInput = optionalNumber(el.subtotalNet);
        const isTaxed = el.taxType.value === 'taxed';
        const taxFactor = isTaxed ? 1 + TAX_RATE : 1;
        const currency = el.currency.value;
        const exchangeRate = currency === 'USD' ? parseDecimal(el.exchangeRate.value) : null;
        const isFraction = el.conversionType.value === 'fraction';
        const conversionFactor = isFraction ? parseDecimal(el.conversionFactor.value) : 1;
        const majorUnit = isFraction ? (el.majorUnit.value.trim() || 'unidad mayor') : '';
        const minorUnit = isFraction ? (el.minorUnit.value.trim() || 'unidad') : 'unidad';

        if (!Number.isFinite(physicalQuantity) || physicalQuantity <= 0) {
          errors.push('La cantidad fÃ­sica comprada debe ser mayor a 0.');
        }

        [
          ['Precio unitario de factura', unitPrice],
          ['Total de lÃ­nea de factura', lineTotal],
          ['Subtotal sin IGV', subtotalInput]
        ].forEach(([label, value]) => {
          if (value !== null && (!Number.isFinite(value) || value < 0)) {
            errors.push(`${label} debe ser un nÃºmero vÃ¡lido y no negativo.`);
          }
        });

        if (currency === 'USD' && (!Number.isFinite(exchangeRate) || exchangeRate <= 0)) {
          errors.push('El tipo de cambio debe ser mayor a 0 cuando la moneda es USD.');
        }

        if (isFraction && (!Number.isFinite(conversionFactor) || conversionFactor <= 0)) {
          errors.push('El factor de conversiÃ³n debe ser mayor a 0.');
        }

        let totalGross = 0;
        let subtotalNet = 0;

        if (el.calcType.value === 'unitGross') {
          if (unitPrice === null) {
            errors.push('Ingresa el precio unitario de factura para este tipo de cÃ¡lculo.');
          } else {
            totalGross = physicalQuantity * unitPrice;
            subtotalNet = totalGross / taxFactor;
          }
        }

        if (el.calcType.value === 'totalGross') {
          if (lineTotal === null) {
            errors.push('Ingresa el total de lÃ­nea de factura para este tipo de cÃ¡lculo.');
          } else {
            totalGross = lineTotal;
            subtotalNet = totalGross / taxFactor;
          }
        }

        if (el.calcType.value === 'subtotalNet') {
          if (subtotalInput === null) {
            errors.push('Ingresa el subtotal sin IGV para este tipo de cÃ¡lculo.');
          } else {
            subtotalNet = subtotalInput;
            totalGross = subtotalNet * taxFactor;
          }
        }

        if (errors.length) {
          showAlert({
            icon: 'error',
            title: 'Revisa los datos',
            html: `<div class="text-left">${errors.map((error) => `<p>â€¢ ${escapeHtml(error)}</p>`).join('')}</div>`,
            confirmButtonColor: '#1d4ed8'
          });
          return null;
        }

        const actualQuantity = physicalQuantity * conversionFactor;
        const igv = isTaxed ? totalGross - subtotalNet : 0;
        const unitCost = subtotalNet / actualQuantity;
        const subtotalPen = currency === 'USD' ? subtotalNet * exchangeRate : subtotalNet;
        const igvPen = currency === 'USD' ? igv * exchangeRate : igv;
        const totalPen = currency === 'USD' ? totalGross * exchangeRate : totalGross;
        const unitCostPen = currency === 'USD' ? unitCost * exchangeRate : unitCost;

        const mismatch = unitPrice !== null && lineTotal !== null
          ? Math.abs((physicalQuantity * unitPrice) - lineTotal) > TOLERANCE
          : false;

        return {
          id: createId(),
          createdAt: new Date().toISOString(),
          productName,
          taxType: el.taxType.value,
          taxLabel: labels.tax,
          taxShortLabel: labels.taxShort,
          calcType: el.calcType.value,
          calcLabel: labels.calc,
          conversionType: el.conversionType.value,
          conversionLabel: labels.conversion,
          currency,
          currencyLabel: labels.currency,
          exchangeRate,
          physicalQuantity,
          actualQuantity,
          conversionFactor,
          majorUnit,
          minorUnit,
          unitPrice,
          lineTotal,
          subtotalNet,
          igv,
          totalGross,
          subtotalPen,
          igvPen,
          totalPen,
          unitCost,
          unitCostPen,
          preferredCurrency: currency,
          mismatch
        };
      }

      function createId() {
        if (window.crypto && crypto.randomUUID) {
          return crypto.randomUUID();
        }
        return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      }

      function metric(label, value, detail = '') {
        return `
          <div class="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <dt class="text-xs font-extrabold uppercase text-slate-500 dark:text-slate-400">${escapeHtml(label)}</dt>
            <dd class="mt-1 text-lg font-extrabold text-slate-950 dark:text-white">${value}</dd>
            ${detail ? `<p class="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">${detail}</p>` : ''}
          </div>
        `;
      }

      function badge(label, tone) {
        const styles = {
          blue: 'bg-blue-50 text-blue-800 ring-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:ring-blue-900',
          green: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900',
          yellow: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900',
          gray: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
          rose: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:ring-rose-900'
        };
        return `<span class="inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-extrabold ring-1 ${styles[tone]}">${escapeHtml(label)}</span>`;
      }

      function getPrimaryCost(result) {
        const preferredCurrency = result.preferredCurrency || result.currency;
        if (preferredCurrency === 'PEN' && result.currency === 'USD') {
          return { currency: 'PEN', value: result.unitCostPen };
        }
        return { currency: result.currency, value: result.unitCost };
      }

      function renderEmptyResult() {
        el.resultsCard.innerHTML = `
          <div class="flex min-h-[520px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 text-center dark:border-slate-700 dark:bg-slate-950">
            <div class="mb-4 flex h-14 w-14 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200">
              <i class="ph ph-receipt text-4xl"></i>
            </div>
            <h2 class="text-xl font-extrabold text-slate-950 dark:text-white">Resultado listo para calcular</h2>
            <p class="mt-2 max-w-sm text-sm font-medium text-slate-500 dark:text-slate-400">La tarjeta mostrarÃ¡ el costo exacto sin IGV, con 4 decimales para registrar en el sistema.</p>
          </div>
        `;
      }

      function renderResult(result) {
        const primary = getPrimaryCost(result);
        const isUsd = result.currency === 'USD';
        const quantityUnit = result.conversionType === 'fraction' ? result.majorUnit : 'unidad';
        const realUnit = result.conversionType === 'fraction' ? result.minorUnit : 'unidad';
        const conversionBadge = result.conversionType === 'fraction'
          ? badge('ConversiÃ³n de unidad', 'green')
          : badge('Solo IGV', 'blue');
        const taxBadge = result.taxType === 'exempt'
          ? badge('Exonerado', 'gray')
          : badge('Gravado 18%', 'blue');
        const currencyBadge = result.currency === 'USD'
          ? badge('USD', 'yellow')
          : badge('PEN', 'green');

        el.resultsCard.innerHTML = `
          <div class="space-y-4">
            <div class="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p class="text-sm font-extrabold uppercase text-blue-700 dark:text-blue-300">Resultado actual</p>
                <h2 class="mt-1 text-2xl font-extrabold text-slate-950 dark:text-white">${escapeHtml(result.productName)}</h2>
              </div>
              <div class="flex flex-wrap gap-2 sm:justify-end">
                ${taxBadge}
                ${currencyBadge}
                ${conversionBadge}
              </div>
            </div>

            <div class="rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/70">
              <p class="text-sm font-extrabold uppercase text-blue-800 dark:text-blue-200">Precio exacto para registrar en el sistema</p>
              <div class="mt-2 break-words text-4xl font-extrabold tracking-normal text-blue-950 dark:text-white">${money(primary.value, primary.currency, 4)}</div>
              <p class="mt-1 text-sm font-bold text-blue-800 dark:text-blue-200">Costo unitario sin IGV por ${escapeHtml(realUnit)}</p>
              ${isUsd ? `
                <div class="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-white p-1 dark:bg-slate-900">
                  <button type="button" data-result-action="currency" data-currency="USD" class="rounded-lg px-3 py-2 text-sm font-extrabold transition ${primary.currency === 'USD' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}">Copiar USD</button>
                  <button type="button" data-result-action="currency" data-currency="PEN" class="rounded-lg px-3 py-2 text-sm font-extrabold transition ${primary.currency === 'PEN' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}">Copiar PEN</button>
                </div>
              ` : ''}
            </div>

            <dl class="grid gap-3 sm:grid-cols-2">
              ${metric('Tipo de operaciÃ³n', escapeHtml(result.taxLabel))}
              ${metric('Moneda usada', escapeHtml(result.currencyLabel), isUsd ? `TC ${formatNumber(result.exchangeRate, 4)}` : '')}
              ${metric('Cantidad fÃ­sica', escapeHtml(quantityText(result.physicalQuantity, quantityUnit)))}
              ${metric('Cantidad real convertida', escapeHtml(quantityText(result.actualQuantity, realUnit)), result.conversionType === 'fraction' ? `Factor ${formatNumber(result.conversionFactor, 4).replace(/\.?0+$/, '')}` : '')}
              ${metric('Subtotal sin IGV', money(result.subtotalNet, result.currency, 2), isUsd ? money(result.subtotalPen, 'PEN', 2) : '')}
              ${metric('IGV calculado', money(result.igv, result.currency, 2), isUsd ? money(result.igvPen, 'PEN', 2) : '')}
              ${metric('Total con IGV', money(result.totalGross, result.currency, 2), isUsd ? money(result.totalPen, 'PEN', 2) : '')}
              ${metric('Costo unitario sin IGV', money(result.unitCost, result.currency, 4), isUsd ? `En soles: ${money(result.unitCostPen, 'PEN', 4)}` : '')}
            </dl>

            <div class="flex flex-col gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row">
              <button type="button" data-result-action="copy" class="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-200 dark:bg-emerald-600 dark:hover:bg-emerald-500 dark:focus:ring-emerald-900">
                <i class="ph ph-copy text-xl"></i>
                Copiar costo unitario
              </button>
              <button type="button" data-result-action="save" class="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-extrabold text-blue-800 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200 dark:hover:bg-blue-900">
                <i class="ph ph-floppy-disk text-xl"></i>
                Guardar en historial
              </button>
            </div>
          </div>
        `;
      }

      function getHistory() {
        try {
          const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      }

      function setHistory(history) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
      }

      function saveCurrentResult() {
        if (!currentResult) return;
        const history = getHistory();
        const record = {
          ...currentResult,
          id: createId(),
          createdAt: new Date().toISOString(),
          savedCostCurrency: getPrimaryCost(currentResult).currency
        };
        delete record.mismatch;
        history.unshift(record);
        setHistory(history);
        renderHistory();
        toast('success', 'Guardado en historial');
      }

      function updateProductFilterOptions(history) {
        const selected = el.productFilter.value;
        const names = [...new Set(history.map((item) => item.productName).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b, 'es'));

        el.productFilter.innerHTML = '<option value="all">Todos</option>' + names
          .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
          .join('');

        if (names.includes(selected)) {
          el.productFilter.value = selected;
        }
      }

      function filterHistory(history) {
        const search = normalizeText(el.searchHistory.value);
        const product = el.productFilter.value;
        const currency = el.currencyFilter.value;
        const conversion = el.conversionFilter.value;
        const tax = el.taxFilter.value;

        return history.filter((item) => {
          const haystack = normalizeText([
            item.productName,
            item.currency,
            item.taxLabel,
            item.conversionLabel,
            item.majorUnit,
            item.minorUnit
          ].join(' '));

          return (!search || haystack.includes(search))
            && (product === 'all' || item.productName === product)
            && (currency === 'all' || item.currency === currency)
            && (conversion === 'all' || item.conversionType === conversion)
            && (tax === 'all' || item.taxType === tax);
        });
      }

      function renderHistory() {
        const history = getHistory();
        updateProductFilterOptions(history);
        const filtered = filterHistory(history);

        el.historyCount.textContent = `${filtered.length} de ${history.length} registro${history.length === 1 ? '' : 's'}`;

        if (!filtered.length) {
          el.historyRows.innerHTML = `
            <tr>
              <td colspan="7" class="px-4 py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
                No hay registros para mostrar.
              </td>
            </tr>
          `;
          return;
        }

        el.historyRows.innerHTML = filtered.map((item) => {
          const isUsd = item.currency === 'USD';
          const quantityUnit = item.conversionType === 'fraction' ? item.majorUnit : 'unidad';
          const realUnit = item.conversionType === 'fraction' ? item.minorUnit : 'unidad';
          const conversionBadge = item.conversionType === 'fraction'
            ? badge('ConversiÃ³n', 'green')
            : badge('Solo IGV', 'blue');
          const taxBadge = item.taxType === 'exempt'
            ? badge('Exonerado', 'gray')
            : badge('Gravado', 'blue');
          const usdBadge = isUsd ? badge('USD', 'yellow') : badge('PEN', 'green');

          return `
            <tr class="align-top transition hover:bg-slate-50 dark:hover:bg-slate-950">
              <td class="whitespace-nowrap px-4 py-4 font-semibold text-slate-600 dark:text-slate-300">${escapeHtml(formatDate(item.createdAt))}</td>
              <td class="px-4 py-4">
                <div class="font-extrabold text-slate-950 dark:text-white">${escapeHtml(item.productName)}</div>
                <div class="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">${escapeHtml(item.calcLabel)}</div>
              </td>
              <td class="px-4 py-4">
                <div class="flex flex-wrap gap-2">${conversionBadge}${taxBadge}${usdBadge}</div>
              </td>
              <td class="px-4 py-4 font-semibold text-slate-700 dark:text-slate-200">
                <div>FÃ­sica: ${escapeHtml(quantityText(item.physicalQuantity, quantityUnit))}</div>
                <div class="mt-1">Real: ${escapeHtml(quantityText(item.actualQuantity, realUnit))}</div>
              </td>
              <td class="px-4 py-4 font-semibold text-slate-700 dark:text-slate-200">
                <div>Subtotal: ${money(item.subtotalNet, item.currency, 2)}</div>
                <div class="mt-1">IGV: ${money(item.igv, item.currency, 2)}</div>
                <div class="mt-1">Total: ${money(item.totalGross, item.currency, 2)}</div>
              </td>
              <td class="px-4 py-4">
                <div class="font-extrabold text-slate-950 dark:text-white">${money(item.unitCost, item.currency, 4)}</div>
                ${isUsd ? `<div class="mt-1 text-sm font-bold text-emerald-700 dark:text-emerald-300">${money(item.unitCostPen, 'PEN', 4)}</div>` : ''}
              </td>
              <td class="px-4 py-4">
                <div class="flex justify-end gap-2">
                  <button type="button" data-history-action="copy" data-id="${escapeHtml(item.id)}" class="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800" title="Copiar costo unitario">
                    <i class="ph ph-copy text-xl"></i>
                  </button>
                  <button type="button" data-history-action="delete" data-id="${escapeHtml(item.id)}" class="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-300 bg-rose-50 text-rose-700 transition hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900" title="Eliminar registro">
                    <i class="ph ph-trash text-xl"></i>
                  </button>
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }

      function formatDate(isoString) {
        const date = new Date(isoString);
        if (Number.isNaN(date.getTime())) return '';
        return new Intl.DateTimeFormat('es-PE', {
          dateStyle: 'short',
          timeStyle: 'short'
        }).format(date);
      }

      async function copyText(text) {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
          } else {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.left = '-9999px';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
          }
          toast('success', `Copiado: ${text}`);
        } catch {
          showAlert({
            icon: 'error',
            title: 'No se pudo copiar',
            text: 'Tu navegador bloqueÃ³ el acceso al portapapeles.',
            confirmButtonColor: '#1d4ed8'
          });
        }
      }

      function copyCurrentCost() {
        if (!currentResult) return;
        const primary = getPrimaryCost(currentResult);
        copyText(primary.value.toFixed(4));
      }

      function copyHistoryCost(id) {
        const item = getHistory().find((record) => record.id === id);
        if (!item) return;
        const value = item.savedCostCurrency === 'PEN' && item.currency === 'USD'
          ? item.unitCostPen
          : item.unitCost;
        copyText(Number(value).toFixed(4));
      }

      function deleteHistoryItem(id) {
        const history = getHistory().filter((item) => item.id !== id);
        setHistory(history);
        renderHistory();
        toast('success', 'Registro eliminado');
      }

      function clearHistory() {
        const history = getHistory();
        if (!history.length) {
          toast('info', 'El historial ya estÃ¡ vacÃ­o');
          return;
        }

        showAlert({
          icon: 'warning',
          title: 'Limpiar historial',
          text: 'Esta acciÃ³n eliminarÃ¡ todos los cÃ¡lculos guardados en este navegador.',
          showCancelButton: true,
          confirmButtonText: 'SÃ­, limpiar',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#be123c',
          cancelButtonColor: '#475569'
        }).then((result) => {
          if (!result.isConfirmed) return;
          setHistory([]);
          renderHistory();
          toast('success', 'Historial limpiado');
        });
      }

      function exportCsv() {
        const history = getHistory();
        if (!history.length) {
          toast('info', 'No hay historial para exportar');
          return;
        }

        const headers = [
          'Fecha y hora',
          'Producto',
          'Impuesto',
          'Tipo de calculo',
          'Tipo de conversion',
          'Moneda',
          'Tipo de cambio',
          'Cantidad fisica',
          'Cantidad real',
          'Unidad mayor',
          'Unidad menor',
          'Subtotal sin IGV',
          'IGV',
          'Total con IGV',
          'Costo unitario sin IGV',
          'Costo unitario PEN'
        ];

        const rows = history.map((item) => [
          formatDate(item.createdAt),
          item.productName,
          item.taxLabel,
          item.calcLabel,
          item.conversionLabel,
          item.currency,
          item.exchangeRate ?? '',
          item.physicalQuantity,
          item.actualQuantity,
          item.majorUnit || '',
          item.minorUnit || '',
          item.subtotalNet,
          item.igv,
          item.totalGross,
          item.unitCost,
          item.currency === 'USD' ? item.unitCostPen : ''
        ]);

        const csv = [headers, ...rows]
          .map((row) => row.map(csvCell).join(';'))
          .join('\n');

        const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
        downloadFile(blob, `historial_costos_igv_${new Date().toISOString().slice(0, 10)}.csv`);
      }

      function exportJson() {
        const history = getHistory();
        if (!history.length) {
          toast('info', 'No hay historial para exportar');
          return;
        }

        const json = JSON.stringify(history, null, 2);
        const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
        downloadFile(blob, `historial_calculadora_igv_${new Date().toISOString().slice(0, 10)}.json`);
      }

      function downloadFile(blob, filename) {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
      }

      function importHistoryFile(file) {
        if (!file) return;

        const reader = new FileReader();

        reader.onerror = () => {
          showAlert({
            icon: 'error',
            title: 'No se pudo leer el archivo',
            text: 'Intenta nuevamente con un archivo .json válido.',
            confirmButtonColor: '#1d4ed8'
          });
        };

        reader.onload = async () => {
          let imported = null;

          try {
            imported = JSON.parse(String(reader.result || ''));
          } catch {
            showAlert({
              icon: 'error',
              title: 'Archivo JSON no válido',
              text: 'El archivo seleccionado no se pudo interpretar como JSON.',
              confirmButtonColor: '#1d4ed8'
            });
            return;
          }

          const validation = validateImportedHistory(imported);
          if (!validation.isValid) {
            showAlert({
              icon: 'error',
              title: 'Respaldo no válido',
              text: validation.message,
              confirmButtonColor: '#1d4ed8'
            });
            return;
          }

          const mode = await askImportMode();
          if (mode === 'cancel') return;

          if (mode === 'replace') {
            setHistory(imported);
            renderHistory();
            showAlert({
              icon: 'success',
              title: 'Historial importado',
              text: `Se reemplazó el historial con ${imported.length} registro${imported.length === 1 ? '' : 's'}.`,
              confirmButtonColor: '#1d4ed8'
            });
            return;
          }

          const current = getHistory();
          const combined = mergeHistory(current, imported);
          setHistory(combined.items);
          renderHistory();
          showAlert({
            icon: 'success',
            title: 'Historial importado',
            text: `Se agregaron ${combined.added} registro${combined.added === 1 ? '' : 's'} nuevo${combined.added === 1 ? '' : 's'} y se omitieron ${combined.skipped} duplicado${combined.skipped === 1 ? '' : 's'}.`,
            confirmButtonColor: '#1d4ed8'
          });
        };

        reader.readAsText(file);
      }

      function validateImportedHistory(value) {
        if (!Array.isArray(value)) {
          return {
            isValid: false,
            message: 'El respaldo debe contener un array de registros.'
          };
        }

        const invalidIndex = value.findIndex((item) => {
          return !isPlainObject(item)
            || !item.createdAt
            || !item.productName
            || !Number.isFinite(Number(item.unitCost));
        });

        if (invalidIndex !== -1) {
          return {
            isValid: false,
            message: `El registro ${invalidIndex + 1} no tiene la estructura esperada del historial.`
          };
        }

        return { isValid: true, message: '' };
      }

      function isPlainObject(value) {
        return Object.prototype.toString.call(value) === '[object Object]';
      }

      async function askImportMode() {
        if (window.Swal) {
          const result = await Swal.fire({
            icon: 'question',
            title: '¿Cómo deseas importar el historial?',
            text: 'Puedes reemplazar todo el historial actual o combinarlo evitando duplicados.',
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: 'Reemplazar historial actual',
            denyButtonText: 'Combinar con historial actual',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#1d4ed8',
            denyButtonColor: '#047857',
            cancelButtonColor: '#475569'
          });

          if (result.isConfirmed) return 'replace';
          if (result.isDenied) return 'merge';
          return 'cancel';
        }

        if (window.confirm('Aceptar: Reemplazar historial actual.\nCancelar: elegir entre combinar o cancelar.')) {
          return 'replace';
        }

        return window.confirm('Aceptar: Combinar con historial actual.\nCancelar: Cancelar importación.')
          ? 'merge'
          : 'cancel';
      }

      function mergeHistory(current, imported) {
        const currentIds = new Set(current.map((item) => String(item.id || '').trim()).filter(Boolean));
        const currentDetails = new Set(current.map(historyDetailKey));
        const additions = [];
        let added = 0;
        let skipped = 0;

        imported.forEach((item) => {
          const itemId = String(item.id || '').trim();
          const detailKey = historyDetailKey(item);
          const isDuplicate = (itemId && currentIds.has(itemId)) || currentDetails.has(detailKey);

          if (isDuplicate) {
            skipped += 1;
            return;
          }

          additions.push(item);
          added += 1;

          if (itemId) currentIds.add(itemId);
          currentDetails.add(detailKey);
        });

        return { items: [...additions, ...current], added, skipped };
      }

      function historyDetailKey(item) {
        return [
          String(item.createdAt || '').trim(),
          normalizeText(item.productName),
          Number(item.unitCost).toFixed(6)
        ].join('|');
      }

      function csvCell(value) {
        const text = String(value ?? '');
        const escaped = text.replaceAll('"', '""');
        return /[;"\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
      }

      function resetForm() {
        el.form.reset();
        currentResult = null;
        updateFormState();
        renderEmptyResult();
      }

      function setTheme(theme) {
        const isDark = theme === 'dark';
        document.documentElement.classList.toggle('dark', isDark);
        localStorage.setItem(THEME_KEY, theme);
        el.themeIcon.className = isDark ? 'ph ph-sun text-xl' : 'ph ph-moon text-xl';
        el.themeLabel.textContent = isDark ? 'Modo claro' : 'Modo oscuro';
      }

      function initTheme() {
        const saved = localStorage.getItem(THEME_KEY);
        const fallback = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        setTheme(saved || fallback);
      }

      el.form.addEventListener('submit', (event) => {
        event.preventDefault();
        const result = validateAndCalculate();
        if (!result) return;

        currentResult = result;
        renderResult(currentResult);

        if (result.mismatch) {
          showAlert({
            icon: 'warning',
            title: 'Ojo',
            text: 'El precio unitario y el total de lÃ­nea no coinciden. Revisa si uno ya incluye IGV, si hay redondeo de factura o si escribiste mal un dato.',
            confirmButtonColor: '#1d4ed8'
          });
        }
      });

      el.currency.addEventListener('change', updateFormState);
      el.conversionType.addEventListener('change', updateFormState);
      el.calcType.addEventListener('change', updateFormState);
      el.clearFormButton.addEventListener('click', resetForm);
      el.clearHistoryButton.addEventListener('click', clearHistory);
      el.exportCsvButton.addEventListener('click', exportCsv);
      el.exportJsonButton.addEventListener('click', exportJson);
      el.importJsonButton.addEventListener('click', () => el.importJsonInput.click());
      el.importJsonInput.addEventListener('change', (event) => {
        const file = event.target.files && event.target.files[0];
        importHistoryFile(file);
        event.target.value = '';
      });

      el.themeToggle.addEventListener('click', () => {
        const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
        setTheme(next);
      });

      [el.searchHistory, el.productFilter, el.currencyFilter, el.conversionFilter, el.taxFilter].forEach((input) => {
        input.addEventListener(input.tagName === 'INPUT' ? 'input' : 'change', renderHistory);
      });

      el.resultsCard.addEventListener('click', (event) => {
        const button = event.target.closest('[data-result-action]');
        if (!button || !currentResult) return;

        if (button.dataset.resultAction === 'copy') {
          copyCurrentCost();
        }

        if (button.dataset.resultAction === 'save') {
          saveCurrentResult();
        }

        if (button.dataset.resultAction === 'currency') {
          currentResult.preferredCurrency = button.dataset.currency;
          renderResult(currentResult);
        }
      });

      el.historyRows.addEventListener('click', (event) => {
        const button = event.target.closest('[data-history-action]');
        if (!button) return;

        if (button.dataset.historyAction === 'copy') {
          copyHistoryCost(button.dataset.id);
        }

        if (button.dataset.historyAction === 'delete') {
          deleteHistoryItem(button.dataset.id);
        }
      });

      initTheme();
      updateFormState();
      renderEmptyResult();
      renderHistory();
    })();
