import { Component, JSX, onMount } from 'solid-js';
import { hierarchy, tree } from 'd3-hierarchy';
import { zoom, zoomIdentity } from 'd3-zoom';
import { select } from 'd3-selection';
import type { D3ZoomEvent } from 'd3-zoom';
import { TreeNode } from '../../lib/core/type';

export function createTreeLayout(
  data: TreeNode, 
  NodeComponent: Component<{ node: TreeNode }>
): JSX.Element {
  let svgRef: SVGSVGElement | undefined;
  
  const root = hierarchy(data);
  
  // 首先计算每个节点的深度和每层的节点数量
  const maxDepth = Math.max(...root.descendants().map(d => d.depth));
  const depthCount = new Map<number, number>();
  root.descendants().forEach(node => {
    depthCount.set(node.depth, (depthCount.get(node.depth) || 0) + 1);
  });

  // 自定义布局函数
  function customLayout(root: any) {
    const dx = 200; // 代际间距（水平间距）
    const dy = 100; // 同代节点间距（垂直间距）
    const startY = 100; // 每代起始的Y坐标
    
    // 为每个节点分配位置
    root.descendants().forEach((node: any) => {
      // 水平位置由深度决定，所有同代节点的x坐标相同
      node.y = node.depth * dx;
      
      // 找出同深度的所有节点
      const nodesAtDepth = root.descendants()
        .filter((n: any) => n.depth === node.depth)
        .sort((a: any, b: any) => {
          // 可以根据需要添加排序逻辑
          return a.data.person.birthDate?.localeCompare(b.data.person.birthDate || '') || 0;
        });
      
      // 获取当前节点在同深度节点中的索引
      const index = nodesAtDepth.indexOf(node);
      
      // 垂直位置：每代都从相同的Y坐标开始，然后按索引递增
      node.x = startY + (index * dy);
    });

    return root;
  }

  // 应用自定义布局
  const nodes = customLayout(root);
  
  // 修改连接线生成函数
  function generateLinkPath(source: any, target: any): string {
    const sourceX = source.x;
    const sourceY = source.y;
    const targetX = target.x;
    const targetY = target.y;
    
    // 控制点的水平偏移量
    const deltaX = (targetY - sourceY) * 0.4;
    
    // 使用三次贝塞尔曲线
    return `
      M ${sourceY} ${sourceX}
      C ${sourceY + deltaX} ${sourceX},
        ${targetY - deltaX} ${targetX},
        ${targetY} ${targetX}
    `;
  }

  function renderNode(node: any): JSX.Element {
    const x = node.x;
    const y = node.y;

    return (
      <>
        {node.children?.map((child: any) => (
          <>
            <path
              d={generateLinkPath(node, child)}
              stroke="#999"
              stroke-width="1.5"
              fill="none"
              class="tree-connection"
              style={{
                "stroke-dasharray": "none",  // 移除虚线效果
                "transition": "stroke-width 0.3s ease, opacity 0.3s ease"  // 添加过渡效果
              }}
            />
            {renderNode(child)}
          </>
        ))}

        <g transform={`translate(${y},${x})`}>
          <circle 
            r="24" 
            fill="white" 
            stroke={node.data.person.gender === 0 ? "#4a9eff" : "#ff4a4a"}
            stroke-width="2"
            class="node-circle"
          />
          <circle 
            r="22" 
            fill={node.data.person.gender === 0 ? "#4a9eff" : "#ff4a4a"}
            opacity="0.9"
          />
          <text
            text-anchor="middle"
            dy="5"
            fill="white"
            style={{ 
              "font-size": "12px",
              "font-weight": "bold",
              "text-shadow": "0 1px 2px rgba(0,0,0,0.2)"
            }}
          >
            {node.data.person.firstName}
          </text>
          
          <text
            text-anchor="middle"
            y="30"
            fill="#666"
            style={{ 
              "font-size": "10px"
            }}
          >
            {node.data.person.birthDate?.slice(0,4)}
          </text>
        </g>
      </>
    );
  }

  onMount(() => {
    if (!svgRef) return;

    const svg = select(svgRef);
    const g = svg.select('g.zoom-container');
    const width = svgRef.clientWidth;
    const height = svgRef.clientHeight;

    // 计算树的边界
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    nodes.descendants().forEach((d: any) => {
      minX = Math.min(minX, d.x);
      maxX = Math.max(maxX, d.x);
      minY = Math.min(minY, d.y);
      maxY = Math.max(maxY, d.y);
    });

    const treeWidth = maxY - minY;
    const treeHeight = maxX - minX;

    // 计算缩放比例
    const scale = Math.min(
      (width - 100) / (treeWidth + 200),
      (height - 100) / (treeHeight + 100)
    ) * 0.9;

    // 调整初始位置，确保从左侧开始显示
    const translateX = 50;
    const translateY = 50;

    const initialTransform = zoomIdentity
      .translate(translateX, translateY)
      .scale(scale);

    const zoomBehavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 3])
      .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        g.attr('transform', event.transform.toString());
      });

    svg.call(zoomBehavior);
    svg.call(zoomBehavior.transform, initialTransform);
  });

  return (
    <div class="tree-container" style={{ width: "100%", height: "100%" }}>
      <svg 
        ref={svgRef}
        width="100%" 
        height="100%" 
        viewBox="0 0 800 600" 
        preserveAspectRatio="xMidYMid meet" 
        style={{ 
          border: "1px solid #eee",
          "background-color": "#fff",
          "border-radius": "8px"
        }}
      >
        <text x="10" y="20" fill="#666" style={{ "font-size": "12px" }}>
          使用鼠标滚轮缩放，拖动移动视图
        </text>
        
        <g class="zoom-container">
          {nodes && renderNode(nodes)}
        </g>
      </svg>
    </div>
  );
} 