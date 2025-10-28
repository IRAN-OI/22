class MarketOIAnalysis {
    constructor() {
        this.data = {};
        this.dates = ['14040726', '14040727', '14040728', '14040729', '14040730'];
        this.chart = null;
        this.maxDisplayDays = 21; // حداکثر 21 روز نمایش
        this.marketOI = {};
    }

    async init() {
        try {
            await this.loadAllData();
            this.calculateMarketOI();
            this.renderChart();
            this.updateStats();
        } catch (error) {
            console.error('خطا در اجرای برنامه:', error);
        }
    }

    async loadAllData() {
        for (const date of this.dates) {
            try {
                const response = await fetch(`processed_data_${date}.json`);
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const jsonData = await response.json();
                this.data[date] = jsonData;
                console.log(`✅ ${date}: ${jsonData.length} نماد بارگذاری شد`);
            } catch (error) {
                console.error(`❌ خطا در بارگذاری ${date}:`, error);
            }
        }
    }

    getDisplayDates() {
        // فقط 21 روز آخر را نمایش میدهیم
        if (this.dates.length > this.maxDisplayDays) {
            return this.dates.slice(-this.maxDisplayDays);
        }
        return this.dates;
    }

    calculateMarketOI() {
        this.marketOI = {};

        for (const date of this.dates) {
            if (!this.data[date]) continue;

            let totalBuyOI = 0;
            let totalSellOI = 0;
            let totalWeight = 0;
            let validSymbols = 0;

            // فیلتر: حجم 7 روزه >= 60% حجم ماهانه
            const filteredData = this.data[date].filter(item => {
                return item.volume_7days >= (0.6 * item.monthly_volume);
            });

            filteredData.forEach(item => {
                const weight = item.volume_7days;

                // محاسبه OI خرید با وزن حجم
                let buyOI = 0;
                if (item.buy_ratio < 1) {
                    buyOI = (1 - item.buy_ratio) * weight; // سیگنال مثبت
                } else {
                    buyOI = -(item.buy_ratio - 1) * weight; // سیگنال منفی
                }

                // محاسبه OI فروش با وزن حجم
                let sellOI = 0;
                if (item.sell_ratio > 1) {
                    sellOI = (item.sell_ratio - 1) * weight; // سیگنال مثبت
                } else {
                    sellOI = -(1 - item.sell_ratio) * weight; // سیگنال منفی
                }

                totalBuyOI += buyOI;
                totalSellOI += sellOI;
                totalWeight += weight;
                validSymbols++;
            });

            // میانگین وزنی
            if (totalWeight > 0) {
                this.marketOI[date] = {
                    buyOI: totalBuyOI / totalWeight,
                    sellOI: totalSellOI / totalWeight,
                    netOI: (totalBuyOI + totalSellOI) / totalWeight, // مجموع برای خالص
                    symbolCount: validSymbols,
                    totalSymbols: this.data[date].length,
                    filteredSymbols: filteredData.length,
                    totalVolume: totalWeight
                };
            }
        }
    }

   renderChart() {
    const canvas = document.getElementById('oiChart');
    if (!canvas) {
        console.error('Canvas element یافت نشد!');
        return;
    }

    const ctx = canvas.getContext('2d');
    const displayDates = this.getDisplayDates();

    const labels = displayDates.map(d => this.formatDate(d));
    const buyData = displayDates.map(d => this.marketOI[d]?.buyOI || 0);
    const sellData = displayDates.map(d => this.marketOI[d]?.sellOI || 0);
    const netData = displayDates.map(d => this.marketOI[d]?.netOI || 0);

    // حذف رنگ‌بندی پویا برای میله‌ها - رنگ ثابت
    // رنگ‌بندی پویا فقط برای نقاط خط خالص OI
    const netColors = netData.map(value => 
        value < 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
    );

    // محاسبه Moving Average
    const maPeriod = Math.max(2, Math.floor(displayDates.length / 2));
    const trendData = this.calculateMovingAverage(netData, maPeriod);

    // نابود کردن نمودار قبلی
    if (this.chart) {
        this.chart.destroy();
    }

    this.chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'OI خرید',
                    data: buyData,
                    backgroundColor: 'rgba(34, 197, 94, 0.7)',  // سبز ثابت
                    borderColor: 'rgba(34, 197, 94, 1)',
                    borderWidth: 2,
                    borderRadius: 8,
                    barThickness: displayDates.length > 10 ? 25 : 40
                },
                {
                    label: 'OI فروش',
                    data: sellData,
                    backgroundColor: 'rgba(239, 68, 68, 0.7)',  // قرمز ثابت
                    borderColor: 'rgba(239, 68, 68, 1)',
                    borderWidth: 2,
                    borderRadius: 8,
                    barThickness: displayDates.length > 10 ? 25 : 40
                },
                {
                    label: 'خالص OI',
                    data: netData,
                    type: 'line',
                    borderColor: 'rgba(251, 191, 36, 1)',  // نارنجی ثابت برای خط
                    backgroundColor: 'rgba(251, 191, 36, 0.1)',
                    borderWidth: 3,
                    pointRadius: 6,
                    pointBackgroundColor: netColors,  // فقط نقاط رنگی میشن
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    tension: 0.2
                },
                {
                    label: `خط روند (MA ${maPeriod})`,
                    data: trendData,
                    type: 'line',
                    borderColor: 'rgba(156, 163, 175, 0.8)',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    pointRadius: 0,
                    tension: 0.3,
                    fill: false
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: { size: 14 },
                        padding: 15,
                        usePointStyle: true
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(0,0,0,0.9)',
                    padding: 12,
                    displayColors: true,
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            const value = context.parsed.y;
                            label += value.toFixed(3);
                            
                            // اضافه کردن تفسیر سیگنال
                            if (context.datasetIndex === 0) { // OI خرید
                                label += value < 0 ? ' (پول هوشمند خریدار ✅)' : ' (پول هوشمند فروشنده ⚠️)';
                            } else if (context.datasetIndex === 1) { // OI فروش
                                label += value > 0 ? ' (حقیقی‌ها نمی‌فروشند ✅)' : ' (فشار فروش ⚠️)';
                            } else if (context.datasetIndex === 2) { // خالص OI
                                label += value < 0 ? ' (سیگنال صعودی ✅)' : ' (سیگنال نزولی ⚠️)';
                            }
                            return label;
                        },
                        afterLabel: function(context) {
                            const date = displayDates[context.dataIndex];
                            const data = this.marketOI[date];
                            if (data && context.datasetIndex === 0) {
                                return `فیلتر شده: ${data.filteredSymbols}/${data.totalSymbols} نماد`;
                            }
                        }.bind(this)
                    }
                }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(107, 114, 128, 0.1)' },
                    ticks: {
                        font: { size: 12 },
                        color: '#6B7280',
                        maxRotation: 45,
                        minRotation: displayDates.length > 10 ? 45 : 0
                    }
                },
                y: {
                    grid: { color: 'rgba(107, 114, 128, 0.1)' },
                    ticks: {
                        font: { size: 12 },
                        color: '#6B7280',
                        callback: function(value) {
                            return value.toFixed(2);
                        }
                    },
                    title: {
                        display: true,
                        text: 'Open Interest (میانگین وزنی)',
                        font: { size: 14 }
                    }
                }
            }
        }
    });
}

            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            font: { size: 14 },
                            padding: 15,
                            usePointStyle: true
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0,0,0,0.9)',
                        padding: 12,
                        displayColors: true,
                        callbacks: {
                            label: function(context) {
                                let label = context.dataset.label || '';
                                if (label) {
                                    label += ': ';
                                }
                                label += context.parsed.y.toFixed(3);
                                
                                // اضافه کردن تفسیر سیگنال
                                if (context.datasetIndex === 2) { // خالص OI
                                    const value = context.parsed.y;
                                    label += value < 0 ? ' (سیگنال مثبت ✅)' : ' (سیگنال منفی ⚠️)';
                                }
                                return label;
                            },
                            afterLabel: function(context) {
                                const date = displayDates[context.dataIndex];
                                const data = this.marketOI[date];
                                if (data && context.datasetIndex === 0) {
                                    return `فیلتر شده: ${data.filteredSymbols}/${data.totalSymbols} نماد`;
                                }
                            }.bind(this)
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: 12 },
                            color: '#6B7280',
                            maxRotation: 45,
                            minRotation: displayDates.length > 10 ? 45 : 0
                        }
                    },
                    y: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: 12 },
                            color: '#6B7280',
                            callback: function(value) {
                                return value.toFixed(2);
                            }
                        },
                        title: {
                            display: true,
                            text: 'Open Interest (میانگین وزنی)',
                            font: { size: 14 }
                        }
                    }
                }
            }
        });
    }

    calculateMovingAverage(data, period) {
        const result = [];
        for (let i = 0; i < data.length; i++) {
            if (i < period - 1) {
                result.push(null);
            } else {
                let sum = 0;
                for (let j = 0; j < period; j++) {
                    sum += data[i - j];
                }
                result.push(sum / period);
            }
        }
        return result;
    }
    updateStats() {
        const displayDates = this.getDisplayDates();
        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];

        if (!lastOI || !firstOI) {
            console.error('داده‌های OI یافت نشد!');
            return;
        }

        // OI خرید
        const buyElement = document.getElementById('buyOI');
        if (buyElement) {
            buyElement.textContent = lastOI.buyOI.toFixed(3);
            const buyChange = ((lastOI.buyOI - firstOI.buyOI) / Math.abs(firstOI.buyOI || 1) * 100);
            const buyChangeEl = document.getElementById('buyChange');
            if (buyChangeEl) {
                buyChangeEl.textContent = `${buyChange > 0 ? '📈' : '📉'} ${Math.abs(buyChange).toFixed(1)}%`;
                // رنگ بر اساس سیگنال: منفی = مثبت (سبز)
                buyChangeEl.className = `stat-change ${lastOI.buyOI < 0 ? 'positive' : 'negative'}`;
            }
        }

        // OI فروش
        const sellElement = document.getElementById('sellOI');
        if (sellElement) {
            sellElement.textContent = lastOI.sellOI.toFixed(3);
            const sellChange = ((lastOI.sellOI - firstOI.sellOI) / Math.abs(firstOI.sellOI || 1) * 100);
            const sellChangeEl = document.getElementById('sellChange');
            if (sellChangeEl) {
                sellChangeEl.textContent = `${sellChange > 0 ? '📈' : '📉'} ${Math.abs(sellChange).toFixed(1)}%`;
                // رنگ بر اساس سیگنال: مثبت = مثبت (سبز)
                sellChangeEl.className = `stat-change ${lastOI.sellOI > 0 ? 'positive' : 'negative'}`;
            }
        }

        // خالص OI
        const netElement = document.getElementById('netOI');
        if (netElement) {
            netElement.textContent = lastOI.netOI.toFixed(3);
            const netChange = ((lastOI.netOI - firstOI.netOI) / Math.abs(firstOI.netOI || 1) * 100);
            const netChangeEl = document.getElementById('netChange');
            if (netChangeEl) {
                netChangeEl.textContent = `${netChange > 0 ? '📈' : '📉'} ${Math.abs(netChange).toFixed(1)}%`;
                // رنگ بر اساس سیگنال: منفی = مثبت (سبز)
                netChangeEl.className = `stat-change ${lastOI.netOI < 0 ? 'positive' : 'negative'}`;
            }
        }

        // روند کلی
        const trend = this.analyzeTrend();
        const trendElement = document.getElementById('trend');
        if (trendElement) {
            trendElement.textContent = trend.text;
            trendElement.className = `stat-value ${trend.class}`;
        }

        const trendInfoEl = document.getElementById('trendInfo');
        if (trendInfoEl) {
            trendInfoEl.textContent = `بر اساس ${displayDates.length} روز`;
        }

        // اضافه کردن Tooltips تفسیری
        this.addTooltips(lastOI, firstOI, displayDates);
    }

        addTooltips(lastOI, firstOI, displayDates) {
        const statCards = document.querySelectorAll('.stat-card');
        
        if (statCards.length >= 4) {
            // داده روز قبل برای محاسبه تغییرات
            const prevDate = displayDates[displayDates.length - 2];
            const prevOI = prevDate ? this.marketOI[prevDate] : firstOI;
            
            // Tooltip برای OI خرید (باکس اول)
            if (statCards[0]) {
                const buyChange = ((lastOI.buyOI - prevOI.buyOI) / Math.abs(prevOI.buyOI || 1) * 100);
                const periodChange = ((lastOI.buyOI - firstOI.buyOI) / Math.abs(firstOI.buyOI || 1) * 100);
                statCards[0].title = `📊 تحلیل OI خرید:
━━━━━━━━━━━━━━━━━━━
مقدار فعلی: ${lastOI.buyOI.toFixed(3)}
تغییر از روز قبل: ${buyChange > 0 ? '↑' : '↓'} ${Math.abs(buyChange).toFixed(1)}%
تغییر از ابتدای دوره: ${periodChange > 0 ? '↑' : '↓'} ${Math.abs(periodChange).toFixed(1)}%

💡 تفسیر سیگنال:
${lastOI.buyOI < 0 ? '✅ پول هوشمند در حال خرید است (سیگنال مثبت)' : '⚠️ پول هوشمند در حال فروش است (سیگنال منفی)'}

📈 نحوه محاسبه:
میانگین وزنی نسبت خرید حقیقی به کل بازار
منفی = خرید حقیقی کمتر از میانگین
مثبت = خرید حقیقی بیشتر از میانگین`;
            }

            // Tooltip برای OI فروش (باکس دوم)
            if (statCards[1]) {
                const sellChange = ((lastOI.sellOI - prevOI.sellOI) / Math.abs(prevOI.sellOI || 1) * 100);
                const periodChange = ((lastOI.sellOI - firstOI.sellOI) / Math.abs(firstOI.sellOI || 1) * 100);
                statCards[1].title = `📊 تحلیل OI فروش:
━━━━━━━━━━━━━━━━━━━
مقدار فعلی: ${lastOI.sellOI.toFixed(3)}
تغییر از روز قبل: ${sellChange > 0 ? '↑' : '↓'} ${Math.abs(sellChange).toFixed(1)}%
تغییر از ابتدای دوره: ${periodChange > 0 ? '↑' : '↓'} ${Math.abs(periodChange).toFixed(1)}%

💡 تفسیر سیگنال:
${lastOI.sellOI > 0 ? '✅ حقیقی‌ها تمایل به فروش ندارند (سیگنال مثبت)' : '⚠️ فشار فروش حقیقی‌ها زیاد است (سیگنال منفی)'}

📉 نحوه محاسبه:
میانگین وزنی نسبت فروش حقیقی به کل بازار
مثبت = فروش حقیقی بیشتر از میانگین
منفی = فروش حقیقی کمتر از میانگین`;
            }

            // Tooltip برای خالص OI (باکس سوم)
            if (statCards[2]) {
                const netChange = ((lastOI.netOI - prevOI.netOI) / Math.abs(prevOI.netOI || 1) * 100);
                const periodChange = ((lastOI.netOI - firstOI.netOI) / Math.abs(firstOI.netOI || 1) * 100);
                statCards[2].title = `📊 تحلیل خالص OI:
━━━━━━━━━━━━━━━━━━━
مقدار فعلی: ${lastOI.netOI.toFixed(3)}
تغییر از روز قبل: ${netChange > 0 ? '↑' : '↓'} ${Math.abs(netChange).toFixed(1)}%
تغییر از ابتدای دوره: ${periodChange > 0 ? '↑' : '↓'} ${Math.abs(periodChange).toFixed(1)}%

💡 تفسیر سیگنال نهایی:
${lastOI.netOI < 0 ? '✅ قدرت خریداران بیشتر است (سیگنال صعودی)' : '⚠️ قدرت فروشندگان بیشتر است (سیگنال نزولی)'}

🎯 فرمول محاسبه:
خالص OI = OI خرید + OI فروش
منفی = پول هوشمند خریدار است
مثبت = پول هوشمند فروشنده است`;
            }

            // Tooltip برای روند کلی (باکس چهارم)
            if (statCards[3]) {
                const trend = this.analyzeTrend();
                const values = displayDates.map(d => this.marketOI[d]?.netOI || 0);
                const avgValue = values.reduce((a, b) => a + b, 0) / values.length;
                
                statCards[3].title = `📊 تحلیل روند کلی بازار:
━━━━━━━━━━━━━━━━━━━
بازه محاسبه: ${displayDates.length} روز اخیر
میانگین خالص OI دوره: ${avgValue.toFixed(3)}
آخرین مقدار: ${lastOI.netOI.toFixed(3)}

📈 وضعیت روند:
${trend.text}

💡 نحوه تحلیل:
مقایسه میانگین نیمه اول با نیمه دوم دوره
بررسی جهت و شدت تغییرات
تحلیل موقعیت فعلی نسبت به میانگین

🎯 تعداد نمادها:
کل: ${lastOI.totalSymbols} نماد
فیلتر شده: ${lastOI.filteredSymbols} نماد
نماد‌های واجد شرایط: ${((lastOI.filteredSymbols / lastOI.totalSymbols) * 100).toFixed(1)}%`;
            }
        }
    }

    analyzeTrend() {
        const displayDates = this.getDisplayDates();
        const values = displayDates.map(d => this.marketOI[d]?.netOI || 0);
        const lastValue = values[values.length - 1];
        const avgValue = values.reduce((a, b) => a + b, 0) / values.length;

        // محاسبه شیب روند
        let trendSlope = 0;
        if (values.length > 1) {
            const firstHalf = values.slice(0, Math.floor(values.length / 2));
            const secondHalf = values.slice(Math.floor(values.length / 2));
            const avgFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
            const avgSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
            trendSlope = avgSecond - avgFirst;
        }

        // تحلیل روند بر اساس مقدار و شیب
        if (lastValue < -0.05 && trendSlope < -0.02) {
            return { text: '🚀 صعودی قوی', class: 'positive' };
        } else if (lastValue < -0.02 || (avgValue < 0 && trendSlope < 0)) {
            return { text: '📈 صعودی', class: 'positive' };
        } else if (Math.abs(lastValue) < 0.02 && Math.abs(trendSlope) < 0.01) {
            return { text: '➖ خنثی', class: '' };
        } else if (lastValue > 0.05 && trendSlope > 0.02) {
            return { text: '💥 نزولی شدید', class: 'negative' };
        } else {
            return { text: '📉 نزولی', class: 'negative' };
        }
    }

    formatDate(dateStr) {
        // تبدیل تاریخ از فرمت 14040726 به 07/26
        if (dateStr.length === 8) {
            return `${dateStr.slice(4, 6)}/${dateStr.slice(6, 8)}`;
        }
        return dateStr;
    }
}

// شروع برنامه پس از بارگذاری کامل DOM
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 شروع تحلیل Open Interest بازار...');
    console.log('📊 نسخه: 1.0.0');
    console.log('📅 تاریخ: 1404/08/07');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━');
    
    // ایجاد نمونه از کلاس و شروع تحلیل
    const analysis = new MarketOIAnalysis();
    analysis.init().then(() => {
        console.log('✅ تحلیل با موفقیت انجام شد!');
    }).catch(error => {
        console.error('❌ خطا در اجرای تحلیل:', error);
    });
});

// END OF FILE ✅
