import { Component, createEffect, createSignal } from 'solid-js';
import { useFamilyTree } from '@/lib/core/provider';
import { createTreeLayout } from './tree-layout';
import { Person, TreeNode, Gender, Relationship, RelationType } from '@/lib/core/type';

export default function FamilyTreeContainer() {
  const [treeData, setTreeData] = createSignal<TreeNode | null>(null);
  const { controller } = useFamilyTree();

  createEffect(() => {
    const data = controller.exportFamilyData();
    try {
      const rootPerson = findRootPerson(data.persons, data.relationships);
      if (!rootPerson) {
        console.error('没有找到根节点（没有父节点的成员）');
        return;
      }
      
      const tree = controller.buildTreeStructure('default', rootPerson.identifier);
      console.log('树形数据结构:', JSON.stringify(tree, null, 2));
      setTreeData(tree);
    } catch (error) {
      console.error('构建族谱树失败:', error);
    }
  });

  function findRootPerson(persons: Person[], relationships: Relationship[]): Person | undefined {
    const childrenIds = new Set(
      relationships
        .filter(rel => rel.relationType === RelationType.FATHER_SON)
        .map(rel => rel.fromId)
    );

    return persons.find(person => !childrenIds.has(Number(person.identifier)));
  }

  const TreeNode: Component<{ node: TreeNode }> = (props) => {
    const person = props.node.person;

    return (
      <div 
        class="family-tree-node card"
        style={{ 
          position: "absolute",
          width: "200px",
          "min-height": "120px",
          transform: "translate(-100px, -60px)",
          "background-color": "#fff",
          "border-radius": "8px",
          "box-shadow": "0 2px 4px rgba(0,0,0,0.1)",
          "z-index": "1"
        }}
      >
        <div class="card-content">
          <div class="content has-text-centered">
            <p class={`title is-5 mb-2 ${
              person.gender === Gender.MALE ? 'has-text-info' : 'has-text-danger'
            }`}>
              {person.lastName}{person.firstName}
            </p>
            <p class="subtitle is-6 has-text-grey">
              {person.birthDate} {person.deathDate ? `- ${person.deathDate}` : ''}
            </p>
            {person.signature && (
              <p class="is-size-7 is-italic mt-2">
                "{person.signature}"
              </p>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div class="container">
      <div 
        class="family-tree-container box"
        style={{ 
          height: "calc(100vh - 2rem)",
          "overflow": "hidden",
          "background-color": "hsl(0, 0%, 96%)",
          position: "relative",
          padding: "0.75rem"
        }}
      >
        <div style={{ 
          width: "calc(100% - 4rem)",
          height: "calc(100% - 4rem)",
          margin: "0 auto",
          "background-color": "white",
          "border-radius": "8px",
          "box-shadow": "0 2px 8px rgba(0,0,0,0.1)"
        }}>
          {treeData() && createTreeLayout(treeData()!, TreeNode)}
        </div>
      </div>
    </div>
  );
} 