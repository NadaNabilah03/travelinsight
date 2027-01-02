
// ==============================================
// TRAVELINSIGHT - INTERACTIVE TOURISM DASHBOARD
// ==============================================

const MONTHS = [
    "Januari", "Februari", "Maret", "April",
    "Mei", "Juni", "Juli", "Agustus",
    "September", "Oktober", "November", "Desember"
];

const GEOJSON_URL =
    "https://raw.githubusercontent.com/dmxsan/indonesia-admin-boundaries/v2026.06/processed-data/simplified/02-provinces/indonesia_provinces.geojson";

const COLORS = {
    navy: "#142b45",
    teal: "#16a6a1",
    lightTeal: "#75cfc3",
    pale: "#d9f0ed",
    muted: "#8290a3"
};

let dashboardData;
let currentMetric = "trips";
let indonesiaMap;
let provinceLayer;
let charts = {};
let selectedProvince = null;

// ----------------------------------------------
// FORMAT HELPERS
// ----------------------------------------------

function formatNumber(value) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2
    }).format(value);
}

function formatCompact(value) {
    if (value >= 1_000_000_000) {
        return (value / 1_000_000_000).toFixed(2) + "B";
    }

    if (value >= 1_000_000) {
        return (value / 1_000_000).toFixed(2) + "M";
    }

    if (value >= 1_000) {
        return (value / 1_000).toFixed(1) + "K";
    }

    return formatNumber(value);
}

function getMetricValue(value, total) {
    if (currentMetric === "share") {
        return total ? (value / total) * 100 : 0;
    }

    return value;
}

function formatMetric(value) {
    return currentMetric === "share"
        ? value.toFixed(2) + "%"
        : formatCompact(value);
}

function getMonthTotal(month) {
    return dashboardData.provinceData.reduce(
        (sum, province) => sum + Number(province[month] || 0),
        0
    );
}

function getProvinceTotal(province) {
    return Number(province.Tahunan || 0);
}

function getProvinceMonthValue(province, month) {
    return Number(province[month] || 0);
}

// ----------------------------------------------
// LOAD DATA
// ----------------------------------------------

async function loadDashboard() {
    try {
        const response = await fetch("data/dashboard_data.json");

        if (!response.ok) {
            throw new Error("Cannot load dashboard_data.json");
        }

        dashboardData = await response.json();

        populateProvinceFilter();
        updateKPI();
        createCharts();
        initializeMap();
        setupFilters();
        setupEntranceAnimation();

    } catch (error) {
        console.error(error);

        document.querySelector(".hero").insertAdjacentHTML(
            "beforeend",
            `<p style="color:red;margin-top:15px">
                Dashboard data could not be loaded.
                Check the JSON file path and Live Server.
            </p>`
        );
    }
}

// ----------------------------------------------
// KPI
// ----------------------------------------------

function updateKPI() {
    const summary = dashboardData.summary;

    document.getElementById("totalTrips").textContent =
        formatCompact(summary.totalVisits);

    document.getElementById("totalProvinces").textContent =
        summary.totalProvinces;

    document.getElementById("topProvince").textContent =
        summary.highestProvince;

    document.getElementById("topProvinceTrips").textContent =
        formatCompact(summary.highestProvinceVisits) + " trips";

    document.getElementById("peakMonth").textContent =
        summary.highestMonth;
}

// ----------------------------------------------
// PROVINCE FILTER
// ----------------------------------------------

function populateProvinceFilter() {
    const select = document.getElementById("provinceFilter");

    dashboardData.provinceData.forEach(province => {
        const option = document.createElement("option");

        option.value = province.Provinsi;
        option.textContent = province.Provinsi;

        select.appendChild(option);
    });
}

// ----------------------------------------------
// CHART OPTIONS
// ----------------------------------------------

function commonTooltip() {
    return {
        callbacks: {
            label: context => {
                const value = context.chart.options.indexAxis === "y"
                    ? context.parsed.x
                    : context.parsed.y ?? context.raw;

                return " " + formatMetric(value);
            }
        }
    };
}

function createCharts() {
    createMonthlyChart();
    createTopChart();
    createDistributionChart();
    createMonthlyRankingChart();
    createProvinceTrendChart();
}

// ----------------------------------------------
// CHART 1: MONTHLY TOURISM TREND
// ----------------------------------------------


function getMonthlySeries() {
    const selectedProvince =
        document.getElementById("provinceFilter").value;

    if (selectedProvince === "Indonesia") {
        return MONTHS.map(month => {
            const total = getMonthTotal(month);

            return currentMetric === "share"
                ? (total / dashboardData.summary.totalVisits) * 100
                : total;
        });
    }

    const province = dashboardData.provinceData.find(
        item => item.Provinsi === selectedProvince
    );

    return MONTHS.map(month => {
        const value = getProvinceMonthValue(province, month);

        return currentMetric === "share"
            ? getMetricValue(value, getMonthTotal(month))
            : value;
    });
}

function createMonthlyChart() {
    const ctx = document.getElementById("monthlyChart");

    charts.monthly = new Chart(ctx, {
        type: "line",

        data: {
            labels: MONTHS,
            datasets: [{
                label: "Domestic Tourism Trips",
                data: getMonthlySeries(),
                borderColor: COLORS.teal,
                backgroundColor: "rgba(22,166,161,0.12)",
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointRadius: 4,
                pointHoverRadius: 8,
                pointBackgroundColor: "#ffffff",
                pointBorderColor: COLORS.teal,
                pointBorderWidth: 2
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: {
                duration: 1400,
                easing: "easeOutQuart"
            },
            interaction: {
                intersect: false,
                mode: "index"
            },
            plugins: {
                legend: { display: false },
                tooltip: commonTooltip()
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: value => currentMetric === "share"
                            ? value.toFixed(1) + "%"
                            : formatCompact(value)
                    },
                    grid: { color: "#edf1f5" }
                },
                x: {
                    grid: { display: false }
                }
            }
        }
    });
}

// ----------------------------------------------
// CHART 2: TOP 10 PROVINCES
// ----------------------------------------------

function getAnnualRanking() {
    const total = dashboardData.summary.totalVisits;

    return [...dashboardData.provinceData]
        .sort((a, b) => getProvinceTotal(b) - getProvinceTotal(a))
        .slice(0, 10)
        .map(province => ({
            name: province.Provinsi,
            value: getMetricValue(getProvinceTotal(province), total)
        }));
}

function createTopChart() {
    const ranking = getAnnualRanking();

    charts.top = new Chart(
        document.getElementById("topChart"),
        {
            type: "bar",
            data: {
                labels: ranking.map((item, i) => `${i + 1}. ${item.name}`),
                datasets: [{
                    data: ranking.map(item => item.value),
                    backgroundColor: [
                        "#142b45", "#1c4966", "#21758a",
                        "#16a6a1", "#35b9ad", "#65c8b9",
                        "#83d2c5", "#9ddbd0", "#b5e4dc", "#ccece6"
                    ],
                    borderRadius: 6,
                    barThickness: 17
                }]
            },
            options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 1500,
                    easing: "easeOutQuart"
                },
                plugins: {
                    legend: { display: false },
                    tooltip: commonTooltip()
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        ticks: {
                            callback: value => currentMetric === "share"
                                ? value.toFixed(1) + "%"
                                : formatCompact(value)
                        },
                        grid: { color: "#edf1f5" }
                    },
                    y: { grid: { display: false } }
                }
            }
        }
    );
}

// ----------------------------------------------
// CHART 3: TOURISM DISTRIBUTION
// ----------------------------------------------

function createDistributionChart() {
    const values = dashboardData.distribution.map(item => item.visits);
    const total = values.reduce((sum, value) => sum + value, 0);

    charts.distribution = new Chart(
        document.getElementById("distributionChart"),
        {
            type: "doughnut",
            data: {
                labels: dashboardData.distribution.map(
                    item => item.category
                ),
                datasets: [{
                    data: values.map(value =>
                        getMetricValue(value, total)
                    ),
                    backgroundColor: [COLORS.teal, COLORS.navy],
                    borderWidth: 0,
                    hoverOffset: 12
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "68%",
                animation: {
                    animateRotate: true,
                    duration: 1500
                },
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: {
                            usePointStyle: true,
                            padding: 20
                        }
                    },
                    tooltip: commonTooltip()
                }
            }
        }
    );
}

// ----------------------------------------------
// CHART 4: TOP PROVINCES IN SELECTED MONTH
// ----------------------------------------------

function getMonthlyRanking() {
    const month = document.getElementById("monthFilter").value;

    const rows = dashboardData.provinceData.map(province => {
        const value = month === "all"
            ? getProvinceTotal(province)
            : getProvinceMonthValue(province, month);

        const total = month === "all"
            ? dashboardData.summary.totalVisits
            : getMonthTotal(month);

        return {
            name: province.Provinsi,
            rawValue: value,
            value: getMetricValue(value, total)
        };
    });

    return rows
        .sort((a, b) => b.rawValue - a.rawValue)
        .slice(0, 10);
}

function createMonthlyRankingChart() {
    const ranking = getMonthlyRanking();

    charts.ranking = new Chart(
        document.getElementById("monthlyRankingChart"),
        {
            type: "bar",
            data: {
                labels: ranking.map((item, i) => `${i + 1}. ${item.name}`),
                datasets: [{
                    label: "Tourism Trips",
                    data: ranking.map(item => item.value),
                    backgroundColor: COLORS.teal,
                    borderRadius: 6
                }]
            },
            options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 1200 },
                plugins: {
                    legend: { display: false },
                    tooltip: commonTooltip()
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        ticks: {
                            callback: value => currentMetric === "share"
                                ? value.toFixed(1) + "%"
                                : formatCompact(value)
                        },
                        grid: { color: "#edf1f5" }
                    },
                    y: { grid: { display: false } }
                }
            }
        }
    );
}

// ----------------------------------------------
// CHART 5: TOP 5 MONTHLY TRENDS
// ----------------------------------------------

function createProvinceTrendChart() {
    const topFive = [...dashboardData.provinceData]
        .sort((a, b) => getProvinceTotal(b) - getProvinceTotal(a))
        .slice(0, 5);

    const palette = [
        "#16a6a1",
        "#142b45",
        "#e4a64b",
        "#8c70b5",
        "#e47770"
    ];

    const datasets = topFive.map((province, index) => ({
        label: province.Provinsi,
        data: MONTHS.map(month => {
            const value = getProvinceMonthValue(province, month);

            return currentMetric === "share"
                ? getMetricValue(value, getMonthTotal(month))
                : value;
        }),
        borderColor: palette[index],
        backgroundColor: palette[index],
        borderWidth: 2,
        tension: 0.35,
        pointRadius: 2
    }));

    charts.provinceTrend = new Chart(
        document.getElementById("provinceTrendChart"),
        {
            type: "line",
            data: {
                labels: MONTHS,
                datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 1500 },
                interaction: {
                    mode: "index",
                    intersect: false
                },
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: {
                            usePointStyle: true,
                            padding: 12
                        }
                    },
                    tooltip: commonTooltip()
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: value => currentMetric === "share"
                                ? value.toFixed(1) + "%"
                                : formatCompact(value)
                        },
                        grid: { color: "#edf1f5" }
                    },
                    x: { grid: { display: false } }
                }
            }
        }
    );
}

// ----------------------------------------------
// MAP: INDONESIA CHOROPLETH
// ----------------------------------------------

function normalizeProvinceName(name) {
    const value = String(name || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/^(PROVINSI|PROVINCE)\s+/, "")
        .replace(/[^A-Z]/g, "");

    const aliases = {
        // Bangka Belitung
        "BABEL": "KEPBANGKABELITUNG",
        "BANGKABELITUNG": "KEPBANGKABELITUNG",
        "KEPBANGKABELITUNG": "KEPBANGKABELITUNG",
        "KEPULAUANBANGKABELITUNG": "KEPBANGKABELITUNG",

        // Kepulauan Riau
        "KEPRI": "KEPRIAU",
        "KEPRIAU": "KEPRIAU",
        "KEPULAUANRIAU": "KEPRIAU",

        // DI Yogyakarta
        "DIY": "DIYOGYAKARTA",
        "DIYOGYAKARTA": "DIYOGYAKARTA",
        "YOGYAKARTA": "DIYOGYAKARTA",
        "DAERAHISTIMEWAYOGYAKARTA": "DIYOGYAKARTA",

        // DKI Jakarta
        "DKI": "DKIJAKARTA",
        "JAKARTA": "DKIJAKARTA",
        "DKIJAKARTA": "DKIJAKARTA"
    };

    return aliases[value] || value;
}

function getProvinceFromFeature(feature) {
    const props = feature.properties || {};

    return (
        props.WADMPR ||
        props.NAMOBJ ||
        props.name ||
        props.NAME_1 ||
        props.NAME ||
        props.province ||
        props.PROVINSI ||
        props.shapeName ||
        props.PROV_NAME ||
        props.nm_prov ||
        ""
    );
}

function getMapValues() {
    const month = document.getElementById("monthFilter").value;

    return dashboardData.provinceData.map(province => {
        const value = month === "all"
            ? getProvinceTotal(province)
            : getProvinceMonthValue(province, month);

        const total = month === "all"
            ? dashboardData.summary.totalVisits
            : getMonthTotal(month);

        return {
            name: province.Provinsi,
            rawValue: value,
            value: getMetricValue(value, total)
        };
    });
}

function getMapColor(value, maxValue) {
    if (!maxValue || value === 0) return "#edf3f5";

    const ratio = value / maxValue;

    if (ratio > 0.75) return "#142b45";
    if (ratio > 0.50) return "#21758a";
    if (ratio > 0.25) return "#16a6a1";
    return "#a9ddd5";
}


function updateMap() {
    if (!provinceLayer) return;

    const values = getMapValues();

    const valueLookup = new Map(
        values.map(item => [
            normalizeProvinceName(item.name),
            item
        ])
    );

    const maxValue = Math.max(...values.map(item => item.value));

    provinceLayer.eachLayer(layer => {
        const featureName = normalizeProvinceName(
            getProvinceFromFeature(layer.feature)
        );

        const matched = valueLookup.get(featureName);

        if (!matched) {
            layer.setStyle({
                fillColor: "#e8edef",
                color: "#ffffff",
                weight: 1,
                fillOpacity: 0.8
            });

            layer.unbindTooltip();
            return;
        }

        const isSelected =
            normalizeProvinceName(matched.name) ===
            normalizeProvinceName(selectedProvince);

        layer.setStyle({
            fillColor: isSelected
                ? "#FF9F43"
                : getMapColor(matched.value, maxValue),

            color: isSelected
                ? "#142b45"
                : "#ffffff",

            weight: isSelected ? 3 : 1,

            fillOpacity: isSelected ? 1 : 0.85
        });

        layer.unbindTooltip();

        layer.bindTooltip(
            `<strong>${matched.name}</strong><br>
             ${formatMetric(matched.value)} ${
                currentMetric === "share"
                    ? "of monthly trips"
                    : "trips"
             }`,
            { sticky: true }
        );
    });

    const month = document.getElementById("monthFilter").value;

    document.getElementById("mapSubtitle").textContent =
        month === "all"
            ? "Annual domestic tourism trips by province, 2025."
            : "Domestic tourism trips by province in " + month + ".";
}

async function initializeMap() {
    indonesiaMap = L.map("indonesiaMap", {
        scrollWheelZoom: false
    }).setView([-2.5, 118], 4.5);

    
    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19
        }
    ).addTo(indonesiaMap);


    try {
        const response = await fetch(GEOJSON_URL);

        if (!response.ok) {
            throw new Error("GeoJSON could not be loaded");
        }

        const geoData = await response.json();

        provinceLayer = L.geoJSON(geoData, {
            style: {
                color: "#ffffff",
                weight: 1,
                fillColor: "#a9ddd5",
                fillOpacity: 0.85
            },

            onEachFeature: (feature, layer) => {

                layer.on("mouseover", function () {
                    this.setStyle({
                        weight: 3,
                        color: "#142b45",
                        fillOpacity: 1
                    });
                });

                layer.on("mouseout", function () {
                    updateMap();
                });

                layer.on("click", function (event) {
                
                    if (event.originalEvent?.target?.blur) {
                        event.originalEvent.target.blur();
                    }
                
                    const geoName = normalizeProvinceName(
                        getProvinceFromFeature(feature)
                    );
                
                    const match = dashboardData.provinceData.find(
                        province =>
                            normalizeProvinceName(province.Provinsi) === geoName
                    );
                
                    if (!match) {
                        console.warn("Data provinsi tidak ditemukan:", geoName);
                        return;
                    }
                
                    const filter = document.getElementById("provinceFilter");
                
                    // Klik provinsi yang sama lagi = batal pilih
                    filter.value = selectedProvince === match.Provinsi
                        ? "Indonesia"
                        : match.Provinsi;
                
                    filter.dispatchEvent(new Event("change"));
                });
            }
        }).addTo(indonesiaMap);

        indonesiaMap.fitBounds(provinceLayer.getBounds(), {
            padding: [10, 10]
        });

        updateMap();

    } catch (error) {
        console.error("Map error:", error);

        document.getElementById("mapSubtitle").textContent =
            "Map boundaries could not be loaded. Check your internet connection.";
    }
}

// ----------------------------------------------
// FILTERS AND TOGGLE
// ----------------------------------------------

function updateMonthlyChart() {
    const selectedProvince =
        document.getElementById("provinceFilter").value;

    charts.monthly.data.datasets[0].data = getMonthlySeries();

    charts.monthly.data.datasets[0].label =
        selectedProvince === "Indonesia"
            ? "All Indonesia"
            : selectedProvince;

    charts.monthly.update();

    charts.provinceTrend.data.datasets.forEach(dataset => {
        const province = dashboardData.provinceData.find(
            item => item.Provinsi === dataset.label
        );

        dataset.data = MONTHS.map(month => {
            const value = getProvinceMonthValue(province, month);

            return currentMetric === "share"
                ? getMetricValue(value, getMonthTotal(month))
                : value;
        });
    });

    charts.provinceTrend.update();
}

function updateRankingChart() {
    const ranking = getMonthlyRanking();

    charts.ranking.data.labels = ranking.map((item, i) => `${i + 1}. ${item.name}`);
    charts.ranking.data.datasets[0].data =
        ranking.map(item => item.value);

    charts.ranking.update();

    const month = document.getElementById("monthFilter").value;

    document.getElementById("rankingSubtitle").textContent =
        month === "all"
            ? "Top 10 provinces by annual trips."
            : "Top 10 provinces in " + month + ".";
}

function updateAllVisualizations() {
    updateMonthlyChart();
    updateRankingChart();
    updateMap();
}

function setupFilters() {
    document.getElementById("monthFilter")
        .addEventListener("change", updateAllVisualizations);

    document.getElementById("provinceFilter")
    .addEventListener("change", event => {
        const value = event.target.value;

        selectedProvince = value === "Indonesia" ? null : value;

        updateMonthlyChart();
        updateMap();
    });

    document.querySelectorAll(".metric-btn").forEach(button => {
        button.addEventListener("click", () => {
            document.querySelectorAll(".metric-btn").forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");
            currentMetric = button.dataset.metric;

            updateAllVisualizations();

            // Update charts affected by the metric
            const top = getAnnualRanking();
            charts.top.data.labels = top.map((item, i) => `${i + 1}. ${item.name}`);
            charts.top.data.datasets[0].data = top.map(item => item.value);
            charts.top.update();

            const distributionValues =
                dashboardData.distribution.map(item => item.visits);

            const distributionTotal = distributionValues.reduce(
                (sum, value) => sum + value, 0
            );

            charts.distribution.data.datasets[0].data =
                distributionValues.map(value =>
                    getMetricValue(value, distributionTotal)
                );

            charts.distribution.update();
        });
    });
}

// ----------------------------------------------
// ENTRANCE ANIMATION
// ----------------------------------------------

function setupEntranceAnimation() {
    const elements = document.querySelectorAll(".reveal");

    const observer = new IntersectionObserver(
        (entries, observerInstance) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("visible");
                    observerInstance.unobserve(entry.target);
                }
            });
        },
        {
            threshold: 0.12
        }
    );

    elements.forEach(element => observer.observe(element));
}

// ----------------------------------------------
// START
// ----------------------------------------------

loadDashboard();
