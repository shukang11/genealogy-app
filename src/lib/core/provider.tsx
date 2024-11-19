import { Component, createContext, useContext, createSignal, JSX } from 'solid-js';
import { FamilyTreeController } from './controller';
import { Gender, Person, Relationship, RelationType, TreeNode } from './type';

interface FamilyTreeContextValue {
  controller: FamilyTreeController;
  selectedPerson: () => string;
  setSelectedPerson: (id: string) => void;
  treeData: () => TreeNode | null;
  persons: () => Person[];
  relationships: () => Relationship[];
  addPerson: (person: Person) => void;
  updatePerson: (id: string, updates: Partial<Person>) => void;
  deletePerson: (id: string) => void;
  addRelationship: (relationship: Relationship) => void;
  updateRelationship: (id: number, updates: Partial<Relationship>) => void;
  deleteRelationship: (id: number) => void;
  buildTree: (personId: string) => void;
}

const FamilyTreeContext = createContext<FamilyTreeContextValue>();

export const FamilyTreeProvider: Component<{ children: JSX.Element }> = (props) => {
  const controller = new FamilyTreeController();
  const [selectedPerson, setSelectedPerson] = createSignal<string>('');
  const [treeData, setTreeData] = createSignal<TreeNode | null>(null);
  const [persons, setPersons] = createSignal<Person[]>([]);
  const [relationships, setRelationships] = createSignal<Relationship[]>([]);

  const refreshData = () => {
    // 插入示例数据
    const samplePersons: Person[] = [
      {
        identifier: "1",
        lastName: "张",
        firstName: "德胜",
        treeId: "default",
        gender: Gender.MALE,
        birthDate: "1920-01-15",
        deathDate: "1995-08-23",
        biography: "家族一代族长，为家族打下基础",
        signature: "勤劳传家",
        burialPlace: "河南郑州"
      },
      {
        identifier: "2",
        lastName: "李",
        firstName: "秀珍",
        treeId: "default",
        gender: Gender.FEMALE,
        birthDate: "1922-03-20",
        deathDate: "1998-05-16",
        biography: "贤良淑德，相夫教子"
      },
      {
        identifier: "3",
        lastName: "张",
        firstName: "建国",
        treeId: "default",
        gender: Gender.MALE,
        birthDate: "1945-10-01",
        signature: "继承父业"
      },
      {
        identifier: "4",
        lastName: "王",
        firstName: "丽华",
        treeId: "default",
        gender: Gender.FEMALE,
        birthDate: "1948-06-15"
      },
      {
        identifier: "5",
        lastName: "张",
        firstName: "小明",
        treeId: "default",
        gender: Gender.MALE,
        birthDate: "1970-12-25",
        signature: "开拓创新"
      },
      {
        identifier: "6",
        lastName: "张",
        firstName: "小红",
        treeId: "default",
        gender: Gender.FEMALE,
        birthDate: "1973-08-08"
      },
      {
        identifier: "7",
        lastName: "赵",
        firstName: "燕子",
        treeId: "default",
        gender: Gender.FEMALE,
        birthDate: "1972-04-18"
      },
      {
        identifier: "8",
        lastName: "张",
        firstName: "伟明",
        treeId: "default",
        gender: Gender.MALE,
        birthDate: "1995-03-12"
      },
      {
        identifier: "9",
        lastName: "张",
        firstName: "婷婷",
        treeId: "default",
        gender: Gender.FEMALE,
        birthDate: "1998-11-30"
      }
    ];

    const sampleRelationships: Relationship[] = [
      // 张德胜与李秀珍的夫妻关系
      {
        id: 1,
        fromId: 1,
        toId: 2,
        relationType: RelationType.SPOUSE
      },
      // 张建国是张德胜的儿子
      {
        id: 2,
        fromId: 3,
        toId: 1,
        relationType: RelationType.FATHER_SON
      },
      // 张建国与王丽华的夫妻关系
      {
        id: 3,
        fromId: 3,
        toId: 4,
        relationType: RelationType.SPOUSE
      },
      // 张小明是张建国的儿子
      {
        id: 4,
        fromId: 5,
        toId: 3,
        relationType: RelationType.FATHER_SON
      },
      // 张小红是张建国的女儿
      {
        id: 5,
        fromId: 6,
        toId: 3,
        relationType: RelationType.FATHER_SON
      },
      // 张小明与赵燕子的夫妻关系
      {
        id: 6,
        fromId: 5,
        toId: 7,
        relationType: RelationType.SPOUSE
      },
      // 张伟明是张小明的儿子
      {
        id: 7,
        fromId: 8,
        toId: 5,
        relationType: RelationType.FATHER_SON
      },
      // 张婷婷是张小明的女儿
      {
        id: 8,
        fromId: 9,
        toId: 5,
        relationType: RelationType.FATHER_SON
      },
      // 张小红和张小明的兄妹关系
      {
        id: 9,
        fromId: 6,
        toId: 5,
        relationType: RelationType.SISTER
      }
    ];

    // 将示例数据添加到控制器
    samplePersons.forEach(person => controller.addPerson(person));
    sampleRelationships.forEach(rel => controller.addRelationship(rel));

    // 刷新数据
    const data = controller.exportFamilyData();
    setPersons(data.persons);
    setRelationships(data.relationships);
  };

  const addPerson = (person: Person) => {
    try {
      controller.addPerson(person);
      refreshData();
    } catch (error) {
      console.error('添加人员失败:', error);
      throw error;
    }
  };

  const updatePerson = (id: string, updates: Partial<Person>) => {
    try {
      controller.updatePerson(id, updates);
      refreshData();
      if (selectedPerson() === id) {
        buildTree(id);
      }
    } catch (error) {
      console.error('更新人员失败:', error);
      throw error;
    }
  };

  const deletePerson = (id: string) => {
    try {
      controller.deletePerson(id);
      refreshData();
      if (selectedPerson() === id) {
        setSelectedPerson('');
        setTreeData(null);
      }
    } catch (error) {
      console.error('删除人员失败:', error);
      throw error;
    }
  };

  const addRelationship = (relationship: Relationship) => {
    try {
      controller.addRelationship(relationship);
      refreshData();
      if (selectedPerson()) {
        buildTree(selectedPerson());
      }
    } catch (error) {
      console.error('添加关系失败:', error);
      throw error;
    }
  };

  const updateRelationship = (id: number, updates: Partial<Relationship>) => {
    try {
      controller.updateRelationship(id, updates);
      refreshData();
      if (selectedPerson()) {
        buildTree(selectedPerson());
      }
    } catch (error) {
      console.error('更新关系失败:', error);
      throw error;
    }
  };

  const deleteRelationship = (id: number) => {
    try {
      controller.deleteRelationship(id);
      refreshData();
      if (selectedPerson()) {
        buildTree(selectedPerson());
      }
    } catch (error) {
      console.error('删除关系失败:', error);
      throw error;
    }
  };

  const buildTree = (personId: string) => {
    try {
      const tree = controller.buildTreeStructure('default', personId);
      setTreeData(tree);
    } catch (error) {
      console.error('构建族谱树失败:', error);
      throw error;
    }
  };

  // 初始化数据
  refreshData();

  const value: FamilyTreeContextValue = {
    controller,
    selectedPerson,
    setSelectedPerson,
    treeData,
    persons,
    relationships,
    addPerson,
    updatePerson,
    deletePerson,
    addRelationship,
    updateRelationship,
    deleteRelationship,
    buildTree,
  };

  return (
    <FamilyTreeContext.Provider value={value}>
      {props.children}
    </FamilyTreeContext.Provider>
  );
};

export const useFamilyTree = () => {
  const context = useContext(FamilyTreeContext);
  if (!context) {
    throw new Error('useFamilyTree must be used within a FamilyTreeProvider');
  }
  return context;
};
