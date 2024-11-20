import { Component, createSignal, For } from 'solid-js';
import { Person, Gender } from '../../lib/core/type';
import { PersonEditModal } from './components/person-edit-modal';
import { useFamilyTree } from '../../lib/core/provider';

export const ContactContainer: Component = () => {
  const { 
    persons, 
    addPerson, 
    updatePerson, 
    deletePerson 
  } = useFamilyTree();
  
  const [searchQuery, setSearchQuery] = createSignal('');
  const [selectedGender, setSelectedGender] = createSignal<Gender | 'all'>('all');
  const [isModalOpen, setIsModalOpen] = createSignal(false);
  const [editingPerson, setEditingPerson] = createSignal<Person | undefined>();

  const filteredPersons = () => {
    let filtered = persons();
    
    if (searchQuery()) {
      filtered = filtered.filter(person => 
        person.lastName.includes(searchQuery()) || 
        person.firstName.includes(searchQuery())
      );
    }

    if (selectedGender() !== 'all') {
      filtered = filtered.filter(person => 
        person.gender === selectedGender()
      );
    }

    return filtered;
  };

  const handleEdit = (person: Person) => {
    setEditingPerson(person);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setEditingPerson(undefined);
    setIsModalOpen(true);
  };

  const handleSave = (person: Person) => {
    if (editingPerson()) {
      updatePerson(person.identifier, person);
    } else {
      addPerson(person);
    }
    setIsModalOpen(false);
  };

  const handleDelete = (person: Person) => {
    if (confirm(`确定要删除 ${person.lastName}${person.firstName} 吗？`)) {
      deletePerson(person.identifier);
    }
  };

  const formatLifespan = (person: Person) => {
    const birth = person.birthDate ? new Date(person.birthDate).getFullYear() : '?';
    if (!person.deathDate) {
      return `${birth}-至今`;
    }
    const death = new Date(person.deathDate).getFullYear();
    return `${birth}-${death}`;
  };

  return (
    <div class="container mx-auto p-4">
      <div class="card">
        <div class="card-content">
          <div class="level">
            <div class="level-left">
              <h1 class="title is-4">族谱成员管理</h1>
            </div>
            <div class="level-right">
              <button class="button is-primary" onClick={handleAdd}>
                添加成员
              </button>
            </div>
          </div>

          <div class="columns is-multiline mb-4">
            <div class="column is-6">
              <div class="field">
                <div class="control has-icons-left">
                  <input
                    class="input"
                    type="text"
                    placeholder="搜索成员..."
                    value={searchQuery()}
                    onInput={(e) => setSearchQuery(e.currentTarget.value)}
                  />
                  <span class="icon is-left">
                    <i class="fas fa-search"></i>
                  </span>
                </div>
              </div>
            </div>
            
            <div class="column is-6">
              <div class="field">
                <div class="control">
                  <div class="select">
                    <select
                      value={selectedGender()}
                      onChange={(e) => setSelectedGender(e.currentTarget.value as Gender | 'all')}
                    >
                      <option value="all">全部性别</option>
                      <option value={Gender.MALE}>男</option>
                      <option value={Gender.FEMALE}>女</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="table-container">
            <table class="table is-fullwidth is-striped">
              <thead>
                <tr>
                  <th>姓名</th>
                  <th>性别</th>
                  <th>生命时间</th>
                  <th>个性签名</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <For each={filteredPersons()}>
                  {(person) => (
                    <tr>
                      <td>{person.lastName + person.firstName}</td>
                      <td>{person.gender === Gender.MALE ? '男' : '女'}</td>
                      <td>{formatLifespan(person)}</td>
                      <td>{person.signature || '-'}</td>
                      <td>
                        <div class="buttons are-small">
                          <button 
                            class="button is-info" 
                            onClick={() => handleEdit(person)}
                          >
                            编辑
                          </button>
                          <button 
                            class="button is-danger"
                            onClick={() => handleDelete(person)}
                          >
                            删除
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <PersonEditModal
        isOpen={isModalOpen()}
        person={editingPerson()}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
};

export default ContactContainer;
