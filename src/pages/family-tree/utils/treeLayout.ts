import { hierarchy } from 'd3-hierarchy';
import { TreeNode } from '@/lib/core/type';

export function createCustomLayout(root: any) {
  const dx = 200;
  const dy = 100;
  const startY = 100;
  
  root.descendants().forEach((node: any) => {
    node.y = node.depth * dx;
    
    const nodesAtDepth = root.descendants()
      .filter((n: any) => n.depth === node.depth)
      .sort((a: any, b: any) => {
        return a.data.person.birthDate?.localeCompare(b.data.person.birthDate || '') || 0;
      });
    
    const index = nodesAtDepth.indexOf(node);
    node.x = startY + (index * dy);
  });

  return root;
}

export function generateLinkPath(source: any, target: any): string {
  const deltaX = (target.y - source.y) * 0.4;
  
  return `
    M ${source.y} ${source.x}
    C ${source.y + deltaX} ${source.x},
      ${target.y - deltaX} ${target.x},
      ${target.y} ${target.x}
  `;
} 