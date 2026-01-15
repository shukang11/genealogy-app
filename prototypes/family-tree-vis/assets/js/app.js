// Main Application Logic

let chart;
let familyData;

// Initialize the application
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch('./assets/data/mock.json');
        familyData = await response.json();
        initChart(familyData);
        setupEventListeners();
    } catch (error) {
        console.error("Failed to load data:", error);
    }
});

function initChart(data) {
    if (!data || data.length === 0) return;

    chart = new d3.OrgChart()
        .container('.chart-container')
        .data(data)
        .nodeHeight(d => 100)
        .nodeWidth(d => 220)
        .childrenMargin(d => 50)
        .compactMarginBetween(d => 35)
        .compactMarginPair(d => 30)
        .neighborMargin((a, b) => 20)
        .siblingsMargin(d => 20)
        .buttonContent(({ node, state }) => {
            return `<div style="padding:3px;font-size:10px;margin:auto auto;background-color:lightgray"> <span style="font-size:9px">${node.children ? `<i class="fas fa-angle-up"></i>` : `<i class="fas fa-angle-down"></i>`}</span> ${node.data._directSubordinates}  </div>`
        })
        .nodeContent(function (d, i, arr, state) {
            const color = '#FFFFFF';
            const imageDiffVert = 25 + 2;
            return `
                <div class="node-card bg-white rounded-lg shadow-md border hover:border-blue-500 overflow-hidden h-full flex font-sans" style="border-top: 5px solid #3b82f6;">
                    <div class="w-1/3 bg-gray-100 flex items-center justify-center p-2">
                        <img src="${d.data.imageUrl}" class="rounded-full w-12 h-12 object-cover border-2 border-white shadow-sm" onerror="this.src='https://via.placeholder.com/100'"/>
                    </div>
                    <div class="w-2/3 p-2 flex flex-col justify-center">
                        <div class="text-sm font-bold text-gray-800 truncate">${d.data.name}</div>
                        <div class="text-xs text-gray-500 mb-1">${d.data.title || ''}</div>
                        <div class="text-[10px] text-gray-400">${d.data.dates || ''}</div>
                    </div>
                </div>
            `;
        })
        .onNodeClick(d => {
            showDetails(d.data);
            chart.clearHighlighting();
            chart.setHighlighted(d.data.id).render();
        })
        .render();

    chart.expandAll();
}

function showDetails(data) {
    const panel = document.getElementById('detail-panel');
    const content = document.getElementById('detail-panel-content');

    // Populate content
    let tagsHtml = data.tags ? data.tags.map(tag => `<span class="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full mr-1 mb-1">${tag}</span>`).join('') : '';

    content.innerHTML = `
        <div class="text-center mb-6">
            <img src="${data.imageUrl}" class="w-32 h-32 rounded-full mx-auto mb-4 border-4 border-white shadow-lg object-cover">
            <h2 class="text-2xl font-bold text-gray-900">${data.name}</h2>
            <div class="text-gray-500 text-sm mt-1">${data.title}</div>
            <div class="text-gray-400 text-xs mt-1">${data.dates}</div>
        </div>
        
        <div class="mb-6">
            ${tagsHtml}
        </div>

        <div class="prose prose-sm max-w-none text-gray-700">
            <h3 class="font-bold text-gray-900 mb-2 border-b pb-1">生平简介</h3>
            <p>${data.bio || '暂无生平记载。'}</p>
        </div>
        
        <div class="mt-8 pt-4 border-t border-gray-100 text-center">
            <button onclick="closeDetails()" class="text-gray-400 hover:text-gray-600 text-sm">关闭面板</button>
        </div>
    `;

    // Show panel
    panel.classList.remove('hidden-panel');
    panel.classList.add('visible-panel');
}

function closeDetails() {
    const panel = document.getElementById('detail-panel');
    panel.classList.remove('visible-panel');
    panel.classList.add('hidden-panel');
    chart.clearHighlighting().render();
}

function setupEventListeners() {
    // Search functionality
    const searchInput = document.getElementById('search-input');
    searchInput.addEventListener('input', (e) => {
        const value = e.target.value.toLowerCase();
        if (!value) {
            chart.clearHighlighting();
            return;
        }

        const found = familyData.find(person => person.name.toLowerCase().includes(value));
        if (found) {
            chart.setHighlighted(found.id).render();
            chart.setUpToTheRootHighlighted(found.id).render();
            chart.setCentered(found.id).render();
        }
    });

    // Zoom controls
    document.getElementById('zoom-in').addEventListener('click', () => chart.zoomIn());
    document.getElementById('zoom-out').addEventListener('click', () => chart.zoomOut());
    document.getElementById('zoom-fit').addEventListener('click', () => chart.fit());
}
