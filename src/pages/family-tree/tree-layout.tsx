import { Component, JSX, onMount } from 'solid-js';
import { hierarchy } from 'd3-hierarchy';
import { zoom, zoomIdentity } from 'd3-zoom';
import { select } from 'd3-selection';
import type { D3ZoomEvent } from 'd3-zoom';
import { TreeNode as TreeNodeType } from '../../lib/core/type';
import { TreeNode } from './components/TreeNode';
import { GenerationLabel } from './components/GenerationLabel';
import { createCustomLayout, generateLinkPath } from './utils/treeLayout';

export function createTreeLayout(
  data: TreeNodeType, 
  NodeComponent: Component<{ node: TreeNodeType }>
): JSX.Element {
  let svgRef: SVGSVGElement | undefined;
  
  const root = hierarchy(data);
  
  // 首先计算每个节点的深度和每层的节点数量
  const maxDepth = Math.max(...root.descendants().map(d => d.depth));
  const depthCount = new Map<number, number>();
  root.descendants().forEach(node => {
    depthCount.set(node.depth, (depthCount.get(node.depth) || 0) + 1);
  });

  // 应用自定义布局
  const nodes = createCustomLayout(root);
  
  // 渲染连接线
  function renderLinks() {
    return nodes.descendants().map((node: any) => {
      if (!node.parent) return null;
      return (
        <path
          d={generateLinkPath(node.parent, node)}
          stroke="#999"
          stroke-width="1.5"
          fill="none"
          class="tree-connection"
        />
      );
    });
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
          {/* 先渲染代数标识 */}
          {Array.from(depthCount.entries()).map(([depth, count]) => (
            <GenerationLabel depth={depth} y={depth * 200} />
          ))}
          
          {/* 渲染连接线 */}
          {renderLinks()}
          
          {/* 最后渲染树节点，确保节点在连线上层 */}
          {nodes && nodes.descendants().map((node: any) => (
            <TreeNode node={node.data} x={node.x} y={node.y} />
          ))}
        </g>
      </svg>
    </div>
  );
} 