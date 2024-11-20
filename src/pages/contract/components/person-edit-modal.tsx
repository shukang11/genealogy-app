import { Component, createSignal, createEffect } from 'solid-js';
import { Person, Gender } from '../../../lib/core/type';
import { RelationSelector } from './relation-selector';
import { useFamilyTree } from '../../../lib/core/provider';
import { RelationType } from '../../../lib/core/type';

interface PersonEditModalProps {
  isOpen: boolean;
  person?: Person;
  onClose: () => void;
  onSave: (person: Person) => void;
}

export const PersonEditModal: Component<PersonEditModalProps> = (props) => {
  const { controller } = useFamilyTree();
  const [step, setStep] = createSignal<'info' | 'relation'>('info');
  const [savedPerson, setSavedPerson] = createSignal<Person | null>(null);

  const initialPerson: Person = {
    identifier: '',
    lastName: '',
    firstName: '',
    treeId: '',
    gender: Gender.MALE,
    birthDate: '',
  };

  const [formData, setFormData] = createSignal<Person>(initialPerson);

  createEffect(() => {
    if (props.isOpen) {
      setFormData(props.person || initialPerson);
    }
  });

  const handleInfoSubmit = (e: Event) => {
    e.preventDefault();
    const newPerson = {
      ...formData(),
      identifier: crypto.randomUUID(),
    };
    setSavedPerson(newPerson);
    setStep('relation');
  };

  const handleRelationSave = (relations: Array<{ toId: string; relationType: RelationType }>) => {
    const person = savedPerson()!;
    
    controller.addPerson(person);

    relations.forEach((relation, index) => {
      controller.addRelationship({
        id: Date.now() + index,
        fromId: parseInt(person.identifier),
        toId: parseInt(relation.toId),
        relationType: relation.relationType,
      });
    });

    props.onSave(person);
    setStep('info');
    setSavedPerson(null);
  };

  const handleRelationCancel = () => {
    const person = savedPerson()!;
    controller.addPerson(person);
    props.onSave(person);
    setStep('info');
    setSavedPerson(null);
  };

  return (
    <div class={`modal ${props.isOpen ? 'is-active' : ''}`}>
      <div class="modal-background" onClick={props.onClose}></div>
      <div class="modal-card" style="width: 80vw; max-width: 960px;">
        <header class="modal-card-head">
          <p class="modal-card-title">
            {step() === 'info' 
              ? (props.person ? '编辑成员' : '添加成员') 
              : '设置家族关系'}
          </p>
          <button class="delete" onClick={props.onClose}></button>
        </header>
        
        <section class="modal-card-body">
          {step() === 'info' ? (
            <form onSubmit={handleInfoSubmit}>
              {/* 基本信息部分 */}
              <div class="box">
                <h4 class="title is-5 mb-3">基本信息</h4>
                <div class="columns">
                  <div class="column is-4">
                    <div class="field">
                      <label class="label">姓</label>
                      <div class="control">
                        <input
                          class="input"
                          type="text"
                          value={formData().lastName}
                          onInput={(e) => setFormData({
                            ...formData(),
                            lastName: e.currentTarget.value
                          })}
                        />
                      </div>
                    </div>
                  </div>

                  <div class="column is-4">
                    <div class="field">
                      <label class="label">名</label>
                      <div class="control">
                        <input
                          class="input"
                          type="text"
                          value={formData().firstName}
                          onInput={(e) => setFormData({
                            ...formData(),
                            firstName: e.currentTarget.value
                          })}
                        />
                      </div>
                    </div>
                  </div>

                  <div class="column is-4">
                    <div class="field">
                      <label class="label">性别</label>
                      <div class="control">
                        <div class="select is-fullwidth">
                          <select
                            value={formData().gender}
                            onChange={(e) => setFormData({
                              ...formData(),
                              gender: parseInt(e.currentTarget.value)
                            })}
                          >
                            <option value={Gender.MALE}>男</option>
                            <option value={Gender.FEMALE}>女</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 生平信息部分 */}
              <div class="box">
                <h4 class="title is-5 mb-3">生平信息</h4>
                <div class="columns">
                  <div class="column is-6">
                    <div class="field">
                      <label class="label">出生日期</label>
                      <div class="control">
                        <input
                          class="input"
                          type="date"
                          value={formData().birthDate}
                          onInput={(e) => setFormData({
                            ...formData(),
                            birthDate: e.currentTarget.value
                          })}
                        />
                      </div>
                    </div>
                  </div>

                  <div class="column is-6">
                    <div class="field">
                      <label class="label">死亡日期</label>
                      <div class="control">
                        <input
                          class="input"
                          type="date"
                          value={formData().deathDate || ''}
                          onInput={(e) => setFormData({
                            ...formData(),
                            deathDate: e.currentTarget.value || undefined
                          })}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div class="columns">
                  <div class="column is-12">
                    <div class="field">
                      <label class="label">埋葬地</label>
                      <div class="control">
                        <input
                          class="input"
                          type="text"
                          value={formData().burialPlace || ''}
                          onInput={(e) => setFormData({
                            ...formData(),
                            burialPlace: e.currentTarget.value || undefined
                          })}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 个人描述部分 */}
              <div class="box">
                <h4 class="title is-5 mb-3">个人描述</h4>
                <div class="columns">
                  <div class="column is-6">
                    <div class="field">
                      <label class="label">个性签名</label>
                      <div class="control">
                        <textarea
                          class="textarea"
                          rows="2"
                          value={formData().signature || ''}
                          onInput={(e) => setFormData({
                            ...formData(),
                            signature: e.currentTarget.value || undefined
                          })}
                        />
                      </div>
                    </div>
                  </div>

                  <div class="column is-6">
                    <div class="field">
                      <label class="label">个人简介</label>
                      <div class="control">
                        <textarea
                          class="textarea"
                          rows="2"
                          value={formData().biography || ''}
                          onInput={(e) => setFormData({
                            ...formData(),
                            biography: e.currentTarget.value || undefined
                          })}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <RelationSelector
              person={savedPerson()!}
              existingPersons={Array.from(controller.getAllPersons())}
              onSave={handleRelationSave}
              onCancel={handleRelationCancel}
            />
          )}
        </section>

        {step() === 'info' && (
          <footer class="modal-card-foot">
            <button class="button is-primary" onClick={handleInfoSubmit}>
              下一步
            </button>
            <button class="button" onClick={props.onClose}>
              取消
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}; 