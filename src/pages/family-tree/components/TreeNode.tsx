import { Component } from 'solid-js';
import { TreeNode as TreeNodeType } from '@/lib/core/type';

interface Props {
  node: TreeNodeType;
  x: number;
  y: number;
}

export const TreeNode: Component<Props> = (props) => {
  // 辅助函数
  function getIdentity(person: any, isSpouse: boolean = false): string {
    if (isSpouse) return '配偶';
    
    const gender = person.gender === 0 ? '子' : '女';
    const birthOrder = person.birthOrder || 1;
    const orderPrefix = ['长', '次', '三', '四', '五'][birthOrder - 1] || `${birthOrder}`;
    
    return orderPrefix + gender;
  }

  function getDisplayName(person: any, isSpouse: boolean = false): string {
    if (isSpouse) {
      return `${person.lastName}氏`;
    }
    return person.lastName + person.firstName;
  }

  const person = props.node.person;
  const spouses = props.node.spouses || [];
  const hasSpouse = spouses.length > 0;

  return (
    <g transform={`translate(${props.y},${props.x})`}>
      {/* 共享背景卡片 */}
      {hasSpouse && (
        <rect
          x="-40"
          y="-40"
          width="140"
          height="80"
          rx="4"
          fill="white"
          stroke="#ccc"
          stroke-width="1"
          class="shared-card"
        />
      )}

      {/* 主节点 */}
      <g transform="translate(0,0)">
        <rect
          x="-35"
          y="-35"
          width="70"
          height="70"
          rx="4"
          fill="white"
          stroke={person.gender === 0 ? "#4a9eff" : "#ff4a4a"}
          stroke-width="2"
          class="node-card"
        />
        
        <text
          text-anchor="middle"
          y="-10"
          fill={person.gender === 0 ? "#4a9eff" : "#ff4a4a"}
          style={{ "font-size": "14px", "font-weight": "bold" }}
        >
          {getDisplayName(person)}
        </text>

        <text
          text-anchor="middle"
          y="15"
          fill="#666"
          style={{ "font-size": "12px" }}
        >
          {getIdentity(person)}
        </text>
      </g>

      {/* 配偶节点 */}
      {spouses.map((spouse: any) => (
        <g transform="translate(60,0)">
          <g>
            <line x1="-25" y1="-2" x2="-10" y2="-2" stroke="#e8c8c8" stroke-width="2" />
            <line x1="-25" y1="2" x2="-10" y2="2" stroke="#e8c8c8" stroke-width="2" />
          </g>
          
          <rect
            x="-35"
            y="-35"
            width="70"
            height="70"
            rx="4"
            fill="white"
            stroke={spouse.person.gender === 0 ? "#4a9eff" : "#ff4a4a"}
            stroke-width="2"
            class="node-card spouse-card"
          />
          
          <text
            text-anchor="middle"
            y="-10"
            fill={spouse.person.gender === 0 ? "#4a9eff" : "#ff4a4a"}
            style={{ "font-size": "14px", "font-weight": "bold" }}
          >
            {getDisplayName(spouse.person, true)}
          </text>

          <text
            text-anchor="middle"
            y="15"
            fill="#666"
            style={{ "font-size": "12px" }}
          >
            {getIdentity(spouse.person, true)}
          </text>
        </g>
      ))}
    </g>
  );
}; 