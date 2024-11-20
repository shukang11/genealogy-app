import { Person, Relationship, Tree, TreeNode, RelationType, FamilyData } from './type';

export class FamilyTreeController {
  private persons: Map<string, Person> = new Map();
  private relationships: Map<number, Relationship> = new Map();
  private trees: Map<string, Tree> = new Map();

  // Person 相关操作
  public addPerson(person: Person): void {
    this.persons.set(person.identifier, person);
  }

  public updatePerson(identifier: string, updates: Partial<Person>): void {
    const person = this.persons.get(identifier);
    if (!person) throw new Error('Person not found');
    this.persons.set(identifier, { ...person, ...updates });
  }

  public deletePerson(identifier: string): void {
    // 删除人物时同时需要删除相关的关系
    this.relationships = new Map(
      Array.from(this.relationships.entries()).filter(([_, rel]) => 
        rel.fromId.toString() !== identifier && rel.toId.toString() !== identifier
      )
    );
    this.persons.delete(identifier);
  }

  // Relationship 相关操作
  public addRelationship(relationship: Relationship): void {
    // 验证关系中的人物是否存在
    const fromPerson = this.persons.get(relationship.fromId.toString());
    const toPerson = this.persons.get(relationship.toId.toString());
    if (!fromPerson || !toPerson) throw new Error('Invalid person reference');
    
    this.relationships.set(relationship.id, relationship);
  }

  public updateRelationship(id: number, updates: Partial<Relationship>): void {
    const relationship = this.relationships.get(id);
    if (!relationship) throw new Error('Relationship not found');
    this.relationships.set(id, { ...relationship, ...updates });
  }

  public deleteRelationship(id: number): void {
    this.relationships.delete(id);
  }

  // Tree 相关操作
  public createTree(tree: Tree): void {
    this.trees.set(tree.identifier, tree);
  }

  public updateTree(identifier: string, updates: Partial<Tree>): void {
    const tree = this.trees.get(identifier);
    if (!tree) throw new Error('Tree not found');
    this.trees.set(identifier, { ...tree, ...updates });
  }

  public deleteTree(identifier: string): void {
    this.trees.delete(identifier);
  }

  // 树结构构建
  public buildTreeStructure(treeId: string, rootPersonId: string): TreeNode {
    const rootPerson = this.persons.get(rootPersonId);
    if (!rootPerson) throw new Error('Root person not found');

    const buildNode = (personId: string, processedIds: Set<string>): TreeNode => {
      if (processedIds.has(personId)) {
        return { person: this.persons.get(personId)! };
      }
      
      processedIds.add(personId);
      const node: TreeNode = { person: this.persons.get(personId)! };
      
      // 获取所有关系
      const relationships = Array.from(this.relationships.values());
      
      // 构建子节点
      const childRelations = relationships.filter(r => 
        r.toId.toString() === personId && r.relationType === RelationType.FATHER_SON
      );
      node.children = childRelations.map(r => 
        buildNode(r.fromId.toString(), processedIds)
      );

      // 构建配偶节点
      const spouseRelations = relationships.filter(r =>
        (r.fromId.toString() === personId || r.toId.toString() === personId) 
        && r.relationType === RelationType.SPOUSE
      );
      node.spouses = spouseRelations.map(r => {
        const spouseId = r.fromId.toString() === personId ? r.toId.toString() : r.fromId.toString();
        return buildNode(spouseId, processedIds);
      });

      // 构建兄弟姐妹节点
      const siblingRelations = relationships.filter(r =>
        r.toId.toString() === personId && 
        (r.relationType === RelationType.BROTHER || r.relationType === RelationType.SISTER)
      );
      node.siblings = siblingRelations.map(r =>
        buildNode(r.fromId.toString(), processedIds)
      );

      return node;
    };

    return buildNode(rootPersonId, new Set());
  }

  // 数据导出
  public exportFamilyData(): FamilyData {
    return {
      persons: Array.from(this.persons.values()),
      relationships: Array.from(this.relationships.values())
    };
  }

  // 数据导入
  public importFamilyData(data: FamilyData): void {
    this.persons.clear();
    this.relationships.clear();
    
    data.persons.forEach(person => this.persons.set(person.identifier, person));
    data.relationships.forEach(rel => this.relationships.set(rel.id, rel));
  }

  // 工具方法
  public getChildren(personId: string): Person[] {
    return Array.from(this.relationships.values())
      .filter(r => r.toId.toString() === personId && r.relationType === RelationType.FATHER_SON)
      .map(r => this.persons.get(r.fromId.toString())!)
      .filter(Boolean);
  }

  public getSpouses(personId: string): Person[] {
    return Array.from(this.relationships.values())
      .filter(r => 
        (r.fromId.toString() === personId || r.toId.toString() === personId) &&
        r.relationType === RelationType.SPOUSE
      )
      .map(r => {
        const spouseId = r.fromId.toString() === personId ? r.toId.toString() : r.fromId.toString();
        return this.persons.get(spouseId);
      })
      .filter(Boolean) as Person[];
  }

  public getSiblings(personId: string): Person[] {
    return Array.from(this.relationships.values())
      .filter(r => 
        r.toId.toString() === personId && 
        (r.relationType === RelationType.BROTHER || r.relationType === RelationType.SISTER)
      )
      .map(r => this.persons.get(r.fromId.toString())!)
      .filter(Boolean);
  }

  public getAllPersons(): Person[] {
    return Array.from(this.persons.values());
  }
}
