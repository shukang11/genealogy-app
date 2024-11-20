import { Component, createSignal, For } from 'solid-js';
import { Person, RelationType } from '../../../lib/core/type';

interface RelationSelectorProps {
  person: Person;
  existingPersons: Person[];
  onSave: (relations: Array<{ toId: string; relationType: RelationType }>) => void;
  onCancel: () => void;
}

export const RelationSelector: Component<RelationSelectorProps> = (props) => {
  const [selectedFather, setSelectedFather] = createSignal<string>('');

  const handleSubmit = () => {
    const relations = [];
    if (selectedFather()) {
      relations.push({
        toId: selectedFather(),
        relationType: RelationType.FATHER_SON,
      });
    }
    props.onSave(relations);
  };

  // 过滤可选的父亲（性别为男性的人员）
  const potentialFathers = () => 
    props.existingPersons.filter(p => 
      p.gender === 0 && p.identifier !== props.person.identifier
    );

  return (
    <div class="box">
      <h4 class="title is-5 mb-3">设置家族关系</h4>
      
      <div class="field">
        <label class="label">选择父亲</label>
        <div class="control">
          <div class="select is-fullwidth">
            <select
              value={selectedFather()}
              onChange={(e) => setSelectedFather(e.currentTarget.value)}
            >
              <option value="">请选择</option>
              <For each={potentialFathers()}>
                {(person) => (
                  <option value={person.identifier}>
                    {person.lastName + person.firstName}
                  </option>
                )}
              </For>
            </select>
          </div>
        </div>
      </div>

      <div class="field is-grouped mt-4">
        <div class="control">
          <button class="button is-primary" onClick={handleSubmit}>
            确认关系
          </button>
        </div>
        <div class="control">
          <button class="button" onClick={props.onCancel}>
            跳过
          </button>
        </div>
      </div>
    </div>
  );
}; 