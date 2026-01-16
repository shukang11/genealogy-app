// Main Application Logic

let chart;
let familyData;

// Initialize the application
document.addEventListener('DOMContentLoaded', async () => {
    // Check if data is injected via window (Production/Generated mode)
    if (window.familyData) {
        familyData = window.familyData;
        console.log("Loaded data from window object");
        initChart(familyData);
        setupEventListeners();
    } else {
        // Fallback to fetch (Dev mode)
        try {
            console.log("Fetching mock data...");
            const response = await fetch('./assets/data/mock.json');
            familyData = await response.json();
            initChart(familyData);
            setupEventListeners();
        } catch (error) {
            console.error("Failed to load data:", error);
            // Show error in UI
            document.querySelector('.chart-container').innerHTML =
                `<div class="p-10 text-center text-red-500">Failed to load family data. <br> ${error.message}</div>`;
        }
    }
});

function initChart(data) {
    if (!data || data.length === 0) return;

    // Get configuration based on template name
    const templateName = window.templateName || 'modern';
    const isScrollMode = templateName === 'scroll';

    // Transform flat data to hierarchy if needed (d3-org-chart handles flat data with ID/ParentId)
    // The generator produces flat list of persons? No, generator produces a specific structure.
    // Let's check the generator output structure again.
    // The generator produces: { "project": ..., "persons": [...], "relationships": [...] }
    // d3-org-chart expects a flat array of objects with 'id' and 'parentId' (or similar).

    // We need to transform our data to d3-org-chart format
    try {
        const chartData = transformDataForChart(data);

        chart = new d3.OrgChart()
            .container('.chart-container')
            .data(chartData)
            .nodeHeight(d => isScrollMode ? 180 : 100) // Tall nodes for vertical text in scroll mode
            .nodeWidth(d => isScrollMode ? 60 : 220)  // Narrow nodes for vertical text
            .childrenMargin(d => 50)
            .compactMarginBetween(d => isScrollMode ? 15 : 35) // Tighter packing for scroll
            .compactMarginPair(d => isScrollMode ? 15 : 30)
            .siblingsMargin(d => 20);

        if (isScrollMode) {
            chart.layout("top") // Switch to Top-Down (Hanging Scroll style)
                .linkUpdate(function (d, i, arr) {
                    d3.select(this)
                        .attr("stroke", "#8b4513")
                        .attr("stroke-width", 2);
                });
        } else {
            chart.layout("top"); // Standard Top-Down
        }

        chart.buttonContent(({ node, state }) => {
            const icon = node.children ? `<i class="fas fa-minus"></i>` : `<i class="fas fa-plus"></i>`;
            return `<div style="padding:3px;font-size:10px;margin:auto auto;background-color:lightgray"> <span style="font-size:9px">${icon}</span> ${node.data._directSubordinates}  </div>`
        })
            .nodeContent(function (d, i, arr, state) {
                if (isScrollMode) {
                    return renderScrollNode(d);
                } else {
                    return renderModernNode(d);
                }
            })
            .onNodeClick(d => {
                showDetails(d.data.raw);
                chart.clearHighlighting();
                chart.setHighlighted(d.data.id).render();
            })
            .render();

        chart.expandAll();

    } catch (e) {
        console.error("Chart Render Error:", e);
        document.querySelector('.chart-container').innerHTML = `<div class="p-10 text-red-600 font-bold">Error rendering chart: ${e.message}</div>`;
    }
}

function transformDataForChart(fullData) {
    // 1. Build helper maps
    const parentMap = new Map(); // childId -> parentId
    const spouseMap = new Map(); // personId -> [spouseId]
    const personMap = new Map(); // personId -> personData

    fullData.persons.forEach(p => personMap.set(p.id, p));

    // Map relationships
    fullData.relationships.forEach(rel => {
        if (rel.type === 'parent_child') {
            if (personMap.has(rel.parent) && personMap.has(rel.child)) {
                if (!parentMap.has(rel.child)) {
                    parentMap.set(rel.child, rel.parent);
                }
            }
        } else if (rel.type === 'spouse') {
            if (personMap.has(rel.person1) && personMap.has(rel.person2)) {
                if (!spouseMap.has(rel.person1)) spouseMap.set(rel.person1, []);
                if (!spouseMap.has(rel.person2)) spouseMap.set(rel.person2, []);

                if (!spouseMap.get(rel.person1).includes(rel.person2)) spouseMap.get(rel.person1).push(rel.person2);
                if (!spouseMap.get(rel.person2).includes(rel.person1)) spouseMap.get(rel.person2).push(rel.person1);
            }
        }
    });

    // 2. Identify "Secondary" Spouses (to hide from tree and merge into primary)
    // A spouse is secondary if:
    // - They have no parents in the tree AND
    // - Their partner IS in the tree (has parents or is a root of a lineage)
    // - OR if both are roots, pick one consistently (e.g. male, or ID sorting)
    const secondarySpouses = new Set();

    fullData.persons.forEach(p => {
        if (secondarySpouses.has(p.id)) return; // Already marked

        const spouses = spouseMap.get(p.id);
        if (spouses && spouses.length > 0) {
            // Check if this person should be primary or secondary
            // Simplified logic: If I don't have parents, but my spouse does, I am secondary.
            // If neither has parents, compare IDs or Gender.

            const myParent = parentMap.get(p.id);
            // Check first spouse (simplification for monogamy/main spouse)
            const spouseId = spouses[0];
            const spouseParent = parentMap.get(spouseId);

            if (!myParent && spouseParent) {
                secondarySpouses.add(p.id);
            } else if (!myParent && !spouseParent) {
                // Both are roots. 
                // Prefer Male as primary (traditional) or sorting
                const myGender = p.gender;
                const spouseGender = personMap.get(spouseId).gender;

                if (myGender === 'female' && spouseGender === 'male') {
                    secondarySpouses.add(p.id);
                } else if (myGender === spouseGender && p.id > spouseId) {
                    secondarySpouses.add(p.id); // Arbitrary tie-breaker
                }
            }
            // If I have parent, I'm definitely not secondary (unless I'm removed from my lineage? No.)
        }
    });

    // 3. Build Chart Data
    let chartData = [];

    fullData.persons.forEach(p => {
        if (secondarySpouses.has(p.id)) return; // Skip rendering this node directly

        // Check if I have spouses to attach
        let spouseData = [];
        const spouses = spouseMap.get(p.id);
        if (spouses) {
            spouses.forEach(sId => {
                // If this spouse is marked secondary, attach them here
                if (secondarySpouses.has(sId)) {
                    spouseData.push(personMap.get(sId));
                }
            });
        }

        chartData.push({
            id: p.id,
            parentId: parentMap.get(p.id) || '',
            name: p.name,
            imageUrl: p.photos && p.photos.length > 0 ? p.photos[0] : '',
            title: `第${p.generation || '?'}世`,
            dates: p.life_span || '',
            bio: p.story,
            gender: p.gender,
            spouses: spouseData, // Attach spouse objects
            raw: p
        });
    });

    // 4. Virtual Root Logic
    const roots = chartData.filter(d => d.parentId === '');

    if (roots.length > 1) {
        console.log("Detected multiple roots (" + roots.length + "), adding Virtual Root.");
        const virtualRootId = 'VIRTUAL_ROOT';

        chartData.forEach(d => {
            if (d.parentId === '') d.parentId = virtualRootId;
        });

        chartData.push({
            id: virtualRootId,
            parentId: '',
            name: (fullData.project && fullData.project.name) ? fullData.project.name : '家族',
            title: 'Root',
            imageUrl: '',
            dates: '',
            bio: '',
            spouses: [],
            raw: { id: virtualRootId, name: 'Root' }
        });
    }

    return chartData;
}

// Default Avatar (Inline SVG to prevent network timeouts)
const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%239ca3af'%3E%3Cpath d='M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'/%3E%3C/svg%3E";

function renderModernNode(d) {
    let spouseHtml = '';
    if (d.data.spouses && d.data.spouses.length > 0) {
        // Render first spouse (expand for more if needed)
        const s = d.data.spouses[0];
        spouseHtml = `
            <div class="border-t border-gray-100 mt-1 pt-1 flex items-center bg-pink-50/30 rounded">
                <div class="text-[10px] text-gray-500 mr-1 ml-1">配偶:</div> 
                <div class="text-xs font-medium text-gray-700 truncate">${s.name}</div>
            </div>
        `;
    }

    // Use default avatar if no image or on error
    const imgUrl = d.data.imageUrl || DEFAULT_AVATAR;

    return `
        <div class="node-card bg-white rounded-lg shadow-md border hover:border-blue-500 overflow-hidden h-full flex flex-col justify-between font-sans" style="border-top: 5px solid ${d.data.gender === 'female' ? '#ec4899' : '#3b82f6'};">
            <div class="flex h-full">
                <div class="w-1/3 bg-gray-50 flex items-center justify-center p-1">
                     <img src="${imgUrl}" class="rounded-full w-10 h-10 object-cover border border-gray-200" onerror="this.src='${DEFAULT_AVATAR}'"/>
                </div>
                <div class="w-2/3 p-2 flex flex-col justify-center text-left">
                    <div class="text-sm font-bold text-gray-800 truncate" title="${d.data.name}">${d.data.name}</div>
                    <div class="text-[10px] text-gray-500 mb-0.5">${d.data.title}</div>
                    <div class="text-[9px] text-gray-400">${d.data.dates}</div>
                    ${spouseHtml}
                </div>
            </div>
        </div>
    `;
}

function renderScrollNode(d) {
    const imgUrl = d.data.imageUrl || DEFAULT_AVATAR;
    // Vertical text node for Scroll mode
    return `
        <div class="node-card scroll-node h-full w-full flex flex-col items-center justify-start py-2 border-r-4 border-amber-800 bg-[#fdfbf7] shadow-sm relative overflow-visible">
            <!-- Circle Image at Top -->
            <div class="w-12 h-12 mb-2 rounded-full border-2 border-amber-800 overflow-hidden shrink-0 bg-gray-200">
                 <img src="${imgUrl}" class="w-full h-full object-cover" onerror="this.src='${DEFAULT_AVATAR}'"/>
            </div>
            
            <!-- Vertical Text Container -->
            <div class="writing-vertical-rl text-amber-900 flex-1 flex items-center tracking-widest leading-loose">
                <span class="font-bold text-lg font-serif select-none">${d.data.name}</span>
            </div>
             <div class="writing-vertical-rl text-amber-700/60 text-xs mt-2">
                ${d.data.title}
            </div>
        </div>
    `;
}

function showDetails(data) {
    const panel = document.getElementById('detail-panel');
    const content = document.getElementById('detail-panel-content');

    // Populate content
    const tagsHtml = data.title ? `<span class="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full mr-1 mb-1">${data.title}</span>` : '';

    const lifeSpan = data.life_span ? `<div class="text-gray-400 text-xs mt-1">生卒: ${data.life_span}</div>` : '';
    const courtesy = data.courtesy_name ? `<div class="text-gray-500 text-sm mt-1">字: ${data.courtesy_name}</div>` : '';

    // Process photos if any
    const photoUrl = data.photos && data.photos.length > 0 ? data.photos[0] : DEFAULT_AVATAR;

    content.innerHTML = `
        <div class="text-center mb-6">
            <img src="${photoUrl}" onerror="this.src='${DEFAULT_AVATAR}'" class="w-32 h-32 rounded-full mx-auto mb-4 border-4 border-white shadow-lg object-cover">
            <h2 class="text-2xl font-bold text-gray-900">${data.name}</h2>
            ${courtesy}
            ${lifeSpan}
        </div>
        
        <div class="mb-6 text-center">
            ${tagsHtml}
            ${data.gender === 'male' ? '<span class="inline-block bg-blue-50 text-blue-600 text-xs px-2 py-1 rounded mr-1">男</span>' : '<span class="inline-block bg-pink-50 text-pink-600 text-xs px-2 py-1 rounded mr-1">女</span>'}
        </div>

        <div class="prose prose-sm max-w-none text-gray-700">
            <h3 class="font-bold text-gray-900 mb-2 border-b pb-1">生平简介</h3>
            <p>${data.story || '暂无生平记载。'}</p>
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
    if (chart) {
        chart.clearHighlighting().render();
    }
}

function setupEventListeners() {
    // Search functionality
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const value = e.target.value.toLowerCase();
            if (!value) {
                chart.clearHighlighting();
                return;
            }

            // Note: Chart uses transformed data which wraps original data in d.data
            // But we can search our original data and match ids?
            // Actually chart.data() returns the hierarchical data.
            // Better to search in familyData.persons
            const found = familyData.persons.find(person => person.name.toLowerCase().includes(value));

            if (found) {
                chart.setHighlighted(found.id).render();
                chart.setUpToTheRootHighlighted(found.id).render();
                chart.setCentered(found.id).render();
            }
        });
    }

    // Zoom controls
    const zoomIn = document.getElementById('zoom-in');
    const zoomOut = document.getElementById('zoom-out');
    const zoomFit = document.getElementById('zoom-fit');

    if (zoomIn) zoomIn.addEventListener('click', () => chart.zoomIn());
    if (zoomOut) zoomOut.addEventListener('click', () => chart.zoomOut());
    if (zoomFit) zoomFit.addEventListener('click', () => chart.fit());
}
