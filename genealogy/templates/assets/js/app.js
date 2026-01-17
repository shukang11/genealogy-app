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

// State tracking
let fullChartData = null; // Stores the fully transformed hierarchical data
let currentRootId = null;

function initChart(data) {
    if (!data || data.length === 0) return;

    const templateName = window.templateName || 'modern';
    const isScrollMode = templateName === 'scroll';

    // Store full transformed data once
    if (!fullChartData) {
        try {
            fullChartData = transformDataForChart(data);
        } catch (e) { console.error(e); return; }
    }

    // Determine working set (Drill Down Support)
    let displayData = fullChartData;
    if (currentRootId && currentRootId !== 'VIRTUAL_ROOT') {
        // Find the node and its descendants
        const root = fullChartData.find(d => d.id === currentRootId);
        if (root) {
            // Simple descendant finder (BFS/DFS)
            const descendants = new Set([currentRootId]);
            let queue = [currentRootId];
            while (queue.length > 0) {
                const pid = queue.shift();
                fullChartData.forEach(d => {
                    if (d.parentId === pid) {
                        descendants.add(d.id);
                        queue.push(d.id);
                    }
                });
            }
            // Filter data and clear parentId for the new root
            displayData = fullChartData.filter(d => descendants.has(d.id)).map(d => {
                if (d.id === currentRootId) return { ...d, parentId: '' }; // Break link to parent
                return d;
            });
        }
    }

    try {
        if (templateName === 'generation') {
            renderGenerationView(displayData);
            updateBreadcrumbs();
            return;
        }

        chart = new d3.OrgChart()
            .container('.chart-container')
            .data(displayData)
            .nodeHeight(d => isScrollMode ? 180 : 110)
            .nodeWidth(d => isScrollMode ? 60 : 240)
            .childrenMargin(d => 50)
            .compactMarginBetween(d => isScrollMode ? 15 : 35)
            .compactMarginPair(d => isScrollMode ? 15 : 30)
            .siblingsMargin(d => 20);

        if (isScrollMode) {
            chart.layout("top")
                .linkUpdate(function (d, i, arr) {
                    d3.select(this)
                        .attr("stroke", "#8b4513")
                        .attr("stroke-width", 2);
                });
        } else {
            chart.layout("top");
        }

        chart.buttonContent(({ node, state }) => {
            const icon = node.children ? `<i class="fas fa-minus"></i>` : `<i class="fas fa-plus"></i>`;
            return `<div style="padding:3px;font-size:10px;margin:auto auto;background-color:gray;color:white;border-radius:2px;"> <span style="font-size:9px">${icon}</span> ${node.data._directSubordinates}  </div>`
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

        // Default Collapse: Only show root + 1 generation (Depth 0 and 1)
        if (!currentRootId) {
            console.log("Collapsing to depth 2");
            // Fix: nodesWrapper() is specific to some versions/configs. Use standard D3 selection.
            // We need to access the data bound to the nodes.
            const nodes = chart.getChartState().allNodes;
            if (nodes) {
                nodes.forEach(d => {
                    if (d.depth >= 1) d.data._expanded = false;
                });
            }
            chart.render(); // Re-render to apply collapse
        } else {
            chart.expandAll().render(); // Expand all if in drill-down mode
        }

        // Update UI Controls
        updateBreadcrumbs();

        // Render Fixed Generation Sidebar (if not scroll mode)
        if (!isScrollMode) renderGenerationSidebar();

    } catch (e) {
        console.error("Chart Render Error:", e);
        document.querySelector('.chart-container') ?
            document.querySelector('.chart-container').innerHTML = `<div class="p-10 text-red-600 font-bold">Error rendering chart: ${e.message}</div>`
            : console.error("Container not found");
        // Fallback for gen view container
        document.getElementById('gen-main-container') ?
            document.getElementById('gen-main-container').innerHTML = `<div class="p-10 text-red-600 font-bold">Error rendering chart: ${e.message}</div>`
            : null;
    }
}

function focusOnNode(nodeId) {
    if (window.event) window.event.stopPropagation(); // Safe access
    currentRootId = nodeId;
    initChart(null); // Data cached in fullChartData
}

function resetView() {
    currentRootId = null;
    initChart(null);
}

function updateBreadcrumbs() {
    let html = '';
    if (currentRootId) {
        const rootNode = fullChartData.find(d => d.id === currentRootId);
        html = `
            <button onclick="resetView()" class="bg-gray-200 hover:bg-gray-300 px-3 py-1 rounded text-sm mr-2 flex items-center">
                <i class="fas fa-arrow-left mr-1"></i> 返回全览
            </button>
            <span class="font-bold text-gray-700">当前聚焦: ${rootNode ? rootNode.name : 'Unknown'} (${rootNode ? rootNode.title : ''})</span>
        `;
    } else {
        html = `<span class="text-gray-500 text-sm">全览模式 (默认折叠)</span>`;
    }

    // Inject into a UI container (create if not exists)
    let nav = document.getElementById('chart-nav');
    if (!nav) {
        nav = document.createElement('div');
        nav.id = 'chart-nav';
        nav.className = "absolute top-4 left-4 z-10 bg-white/90 p-2 rounded shadow backdrop-blur-sm flex items-center";
        document.body.appendChild(nav);
    }
    nav.innerHTML = html;
}

function renderGenerationSidebar() {
    // A simplified sidebar that aligns with the chart's generational depth
    // Since syncing zoom is hard, we'll create a static overlay that lists generations
    // But aligning it perfectly requires listening to d3 zoom events. 
    // For now, let's create a visual list on the left.

    // Clean up old sidebar
    const old = document.getElementById('gen-sidebar');
    if (old) old.remove();

    const sidebar = document.createElement('div');
    sidebar.id = 'gen-sidebar';
    sidebar.className = "absolute left-0 top-0 bottom-0 w-12 bg-gray-100/80 border-r border-gray-200 z-0 flex flex-col items-center pt-20 hidden md:flex pointer-events-none"; // Behind chart

    // We can't easily sync this list with D3 zoom. 
    // Instead, let's add generation labels INSIDE the chart SVG as a background layer
    // So we don't use this sidebar div for alignment, but maybe for legends.
    sidebar.innerHTML = `<div class="text-[10px] text-gray-400 rotate-90 mt-10 origin-center whitespace-nowrap">世代指示</div>`;
    document.body.appendChild(sidebar);
}

// ... existing transformDataForChart ...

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
        // Render all spouses if multiple, or just first? Modern card is small.
        // Let's render max 2, textual.
        d.data.spouses.slice(0, 2).forEach((s, idx) => {
            const label = getSpouseLabel(d.data.gender);
            spouseHtml += `
                <div class="border-t border-gray-100 mt-1 pt-1 flex items-center bg-pink-50/30 rounded">
                    <div class="text-[10px] text-gray-500 mr-1 ml-1">${label}${d.data.spouses.length > 1 ? (idx + 1) : ''}:</div> 
                    <div class="text-xs font-medium text-gray-700 truncate">${s.name}</div>
                </div>
            `;
        });
        if (d.data.spouses.length > 2) {
            spouseHtml += `<div class="text-[9px] text-gray-400 pl-1">...等${d.data.spouses.length}位</div>`;
        }
    }

    // Use default avatar if no image or on error
    const imgUrl = d.data.imageUrl || DEFAULT_AVATAR;

    // Calculate Order
    // Note: d.data here is the node object. We need to pass it to helper which expects flat node format
    // d.data has structure from transformDataForChart.
    const orderText = calculateBirthOrder(d.data, fullChartData);
    const orderHtml = orderText ? `<span class="inline-block bg-slate-100 text-slate-500 text-[9px] px-1 rounded ml-1">${orderText}</span>` : '';

    // Calculate Status Badges (Chu Si, etc)
    const statusBadges = getPersonStatus(d.data.id, window.familyData?.relationships);
    const statusHtml = statusBadges.map(s => {
        const colorClass = s.type === 'warn' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600';
        return `<span class="inline-block ${colorClass} text-[9px] px-1 rounded ml-1 border border-current opacity-80">${s.label}</span>`;
    }).join('');

    const lifeSpan = formatLifeSpan(d.data.dates);

    return `
        <div class="node-card bg-white rounded-lg shadow-md border hover:border-blue-500 overflow-hidden h-full flex flex-col justify-between font-sans relative group" style="border-top: 5px solid ${d.data.gender === 'female' ? '#ec4899' : '#3b82f6'};">
            
            <!-- Focus Button (Visible on Hover) -->
            <button onclick="focusOnNode('${d.data.id}')" class="absolute top-1 right-1 p-1 bg-blue-100 hover:bg-blue-200 rounded text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity z-10" title="聚焦此分支">
                <i class="fas fa-tree text-xs"></i>
            </button>

            <div class="flex h-full">
                <div class="w-1/3 bg-gray-50 flex items-center justify-center p-1">
                     <img src="${imgUrl}" class="rounded-full w-10 h-10 object-cover border border-gray-200" onerror="this.src='${DEFAULT_AVATAR}'"/>
                </div>
                <div class="w-2/3 p-2 flex flex-col justify-center text-left">
                    <div class="flex items-center flex-wrap gap-y-1">
                        <div class="text-sm font-bold text-gray-800 truncate" title="${d.data.name}">${d.data.name}</div>
                        ${orderHtml}
                        ${statusHtml}
                    </div>
                    <div class="text-[10px] text-gray-500 mb-0.5">${d.data.title}</div>
                    <div class="text-[9px] text-gray-400">${lifeSpan}</div>
                    ${spouseHtml}
                </div>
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

// ==========================================
// Generation View Impl
// ==========================================

function renderGenerationView(flatData) {
    const container = document.getElementById('gen-main-container');
    if (!container) return;

    container.innerHTML = ''; // Clear

    // 1. Transform Data: Group by Generation -> Parent Group
    const genMap = transformDataForGeneration(flatData);

    // 2. Render each generation row
    // Sort generations
    const sortedGens = Array.from(genMap.keys()).sort((a, b) => a - b);

    sortedGens.forEach(genNum => {
        const groups = genMap.get(genNum);

        // Row Container
        const row = document.createElement('div');
        row.className = 'gen-row';
        row.dataset.gen = genNum;

        // Label
        const label = document.createElement('div');
        label.className = 'gen-label';
        label.innerHTML = `
            <span class="gen-number">${genNum}</span>
            <span class="gen-name">世代</span>
        `;
        row.appendChild(label);

        // Members Container
        const membersDiv = document.createElement('div');
        membersDiv.className = 'gen-members';

        // Sort groups by parent ID (to keep some consistent order, or maybe by birth order of the first child)
        // Group Key is ParentID.
        const sortedGroups = Array.from(groups.entries()).sort((a, b) => {
            // Try to sort by parent's birth year if possible, but we only have ID here easily.
            // Let's just sort by ID for stability.
            return a[0].localeCompare(b[0]);
        });

        sortedGroups.forEach(([parentId, children]) => {
            const groupDiv = document.createElement('div');
            groupDiv.className = 'sibling-group';
            groupDiv.dataset.parent = parentId;

            // Sort children by birth year or order
            children.sort((a, b) => {
                const yearA = (a.raw && parseInt(a.raw.birth_year)) || 9999;
                const yearB = (b.raw && parseInt(b.raw.birth_year)) || 9999;
                return yearA - yearB;
            });

            children.forEach(childNode => {
                const unitDiv = document.createElement('div');
                unitDiv.className = 'family-unit';
                unitDiv.dataset.id = childNode.id;
                unitDiv.dataset.parent = childNode.parentId;

                // Render Card
                unitDiv.innerHTML = renderGenPersonCard(childNode);

                // Interaction
                unitDiv.onclick = (e) => {
                    e.stopPropagation();
                    handleGenPersonClick(childNode.id);
                };

                groupDiv.appendChild(unitDiv);
            });

            membersDiv.appendChild(groupDiv);
        });

        row.appendChild(membersDiv);
        container.appendChild(row);
    });

    // Add click listener to clear highlights
    document.body.addEventListener('click', () => {
        clearGenHighlights();
    });
}

function transformDataForGeneration(flatData) {
    // Map<GenerationNum, Map<ParentID, Array<PersonNode>>>
    const map = new Map();

    flatData.forEach(node => {
        // Skip virtual root in this view? Maybe show it as Gen 0?
        if (node.id === 'VIRTUAL_ROOT') return;

        // Use raw.generation because transformation puts it there
        const gen = (node.raw && node.raw.generation) || 0;

        if (!map.has(gen)) map.set(gen, new Map());

        const genGroups = map.get(gen);
        const parentId = node.parentId || 'ROOT'; // Group roots together

        if (!genGroups.has(parentId)) genGroups.set(parentId, []);
        genGroups.get(parentId).push(node);
    });

    return map;
}

// Helper: Text Formatting
function formatLifeSpan(dates) {
    if (!dates) return '';
    // If format is "YYYY - " or "YYYY-", it implies living
    // But data might just be "YYYY". We need to check if death date is missing.
    // Our generator outputs "birth - death" or "birth".
    if (dates.includes(' -') || dates.endsWith('-')) {
        return dates + ' 至今';
    }
    // If only birth year is present and person is likely alive (hard to know without explicit flag, 
    // but user asked for "if alive". We'll assume if no dash and no death year, it's just birth year.
    // Let's look for " - ?" pattern or standard "birth - death"
    // Ideally the backend should provide this flag.
    // For now, let's treat "YYYY-" as "YYYY - 至今"
    if (dates.match(/^\d{4}-$/)) {
        return dates + ' 至今';
    }
    return dates;
}

// Global Helpers
window.getSpouseLabel = function (gender) {
    return gender === 'female' ? '嫁给' : '妻子';
};

window.calculateBirthOrder = function (node, allData) {
    if (!node.parentId || node.parentId === 'VIRTUAL_ROOT') return '';

    // Find siblings of same gender
    const siblings = allData.filter(d => d.parentId === node.parentId && d.gender === node.gender);

    // Sort by birth year
    siblings.sort((a, b) => {
        const yearA = (a.raw && parseInt(a.raw.birth_year)) || 9999;
        const yearB = (b.raw && parseInt(b.raw.birth_year)) || 9999;
        return yearA - yearB;
    });

    const index = siblings.findIndex(s => s.id === node.id);
    if (index === -1) return '';

    const suffix = node.gender === 'female' ? '女' : '子';
    const rankMap = ['长', '次', '三', '四', '五', '六', '七', '八', '九', '十'];

    if (index < rankMap.length) {
        return rankMap[index] + suffix;
    }
    return `第${index + 1}${suffix}`;
};

// Helper: Logic for Status Badges (Adoption, Heirship)
window.getPersonStatus = function (personId, allRelationships) {
    const status = [];

    // Check Adoption Out (出嗣) - person is 'adoptive_child' or 'child' in adoption_out rel
    const rels = window.familyData ? window.familyData.relationships : [];
    if (!rels) return status;

    // Chu Si ( 出嗣 / Out-Adopted )
    const isOutAdopted = rels.some(r =>
        (r.type === 'adoption_out' && r.adoptive_child === personId) ||
        (r.type === 'adoption_out' && r.child === personId)
    );
    if (isOutAdopted) status.push({ label: '出嗣', type: 'warn' });

    // Guo Ji ( 过继 / Adopted In )
    const isAdoptedIn = rels.some(r =>
        (r.type === 'adoption' && r.adoptive_child === personId) ||
        (r.type === 'adoption' && r.child === personId)
    );
    if (isAdoptedIn) status.push({ label: '过继', type: 'info' });

    return status;
};

// Aliases for local use if needed, but window.* makes them global
const getSpouseLabel = window.getSpouseLabel;
const calculateBirthOrder = window.calculateBirthOrder;
const getPersonStatus = window.getPersonStatus;

function renderGenPersonCard(node) {
    // node is the flat object itself, not wrapped in data
    const d = node;
    const imgUrl = d.imageUrl || DEFAULT_AVATAR;

    // Spouses - Handle Multiple
    let spouseHtml = '';
    if (d.spouses && d.spouses.length > 0) {
        d.spouses.forEach((s, idx) => {
            // For multiple spouses (concurrent or remarriage), maybe label them?
            // If > 1, and no specific label, we can enumerate if needed, or just list.
            // User input: "Multiple wives (pre-founding)".
            // Let's look for simple list.
            const label = getSpouseLabel(d.gender);
            spouseHtml += `
                <div class="spouse-row">
                    <span class="spouse-label">${label}${d.spouses.length > 1 ? (idx + 1) : ''}:</span>
                    <span class="spouse-name">${s.name}</span>
                </div>
             `;
        });
    }

    const birthYear = (d.raw && d.raw.birth_year) ? d.raw.birth_year : '';
    const courtesy = (d.raw && d.raw.courtesy_name) ? '·' + d.raw.courtesy_name : '';

    // Calculate Order
    const orderText = calculateBirthOrder(d, fullChartData);
    const orderHtml = orderText ? `<span class="inline-block bg-slate-100 text-slate-500 text-[9px] px-1 rounded ml-1">${orderText}</span>` : '';

    // Calculate Status Badges (Chu Si, etc)
    const statusBadges = getPersonStatus(d.id, window.familyData?.relationships);
    const statusHtml = statusBadges.map(s => {
        const colorClass = s.type === 'warn' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600';
        return `<span class="inline-block ${colorClass} text-[9px] px-1 rounded ml-1 scale-90 border border-current opacity-80">${s.label}</span>`;
    }).join('');

    const lifeSpan = formatLifeSpan(d.dates);

    return `
        <div class="person-card" data-gender="${d.gender}">
            <div class="card-main">
                <img src="${imgUrl}" class="person-avatar" onerror="this.src='${DEFAULT_AVATAR}'"/>
                <div class="person-info">
                    <div class="flex items-center flex-wrap gap-y-1">
                        <div class="person-name" title="${d.name}">${d.name}</div>
                        ${orderHtml}
                        ${statusHtml}
                    </div>
                    <div class="person-detail">${lifeSpan} ${courtesy}</div>
                </div>
            </div>
            ${spouseHtml ? `<div class="card-spouses">${spouseHtml}</div>` : ''}
        </div>
    `;
}

// Interaction
// Interaction helper
function highlightNode(id, className) {
    const el = document.querySelector(`.family-unit[data-id="${id}"]`);
    if (el) {
        el.classList.add(className);
        if (className === 'highlight-self') {
            el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        }
    }
}

function handleGenPersonClick(personId) {
    clearGenHighlights();
    document.body.classList.add('focus-mode');

    const clickedNode = fullChartData.find(d => d.id === personId);
    if (!clickedNode) return;

    // 1. Highlight Self
    highlightNode(personId, 'highlight-self');
    showDetails(clickedNode.raw);

    // 2. Highlight Children
    const children = fullChartData.filter(d => d.parentId === personId);
    children.forEach(c => highlightNode(c.id, 'highlight-child'));

    // 3. Highlight Siblings (Same Parent, Not Self)
    if (clickedNode.parentId && clickedNode.parentId !== 'VIRTUAL_ROOT') {
        const siblings = fullChartData.filter(d => d.parentId === clickedNode.parentId && d.id !== personId);
        siblings.forEach(s => highlightNode(s.id, 'highlight-sibling'));
    }

    // 4. Highlight Ancestors & Their Siblings (Uncles/Aunts)
    let current = clickedNode;
    let depth = 0;
    while (current && current.parentId && current.parentId !== 'VIRTUAL_ROOT') {
        const parent = fullChartData.find(d => d.id === current.parentId);
        if (!parent) break;

        // Highlight Parent/Ancestor
        // Depth 0 = Direct Parent, Depth > 0 = Grandparents etc.
        const className = depth === 0 ? 'highlight-parent' : 'highlight-ancestor';
        highlightNode(parent.id, className);

        // Highlight Parent's Siblings (Uncles/Aunts)
        // They share the same parent as our 'parent' variable
        if (parent.parentId && parent.parentId !== 'VIRTUAL_ROOT') {
            const uncles = fullChartData.filter(d => d.parentId === parent.parentId && d.id !== parent.id);
            uncles.forEach(u => highlightNode(u.id, 'highlight-relative'));
        }

        current = parent;
        depth++;
    }
}

function clearGenHighlights() {
    document.body.classList.remove('focus-mode');
    const classes = [
        'highlight-self',
        'highlight-parent',
        'highlight-child',
        'highlight-sibling',
        'highlight-ancestor',
        'highlight-relative'
    ];
    classes.forEach(cls => {
        document.querySelectorAll('.' + cls).forEach(el => el.classList.remove(cls));
    });
}
