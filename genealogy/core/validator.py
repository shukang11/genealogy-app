"""
Data validation module for genealogy data
"""

import json
from typing import Dict, List, Any, Tuple
from pathlib import Path
from pydantic import BaseModel, ValidationError, field_validator
from datetime import datetime


class PersonModel(BaseModel):
    """人物数据模型"""
    name: str = ""
    surname: str = ""
    given_name: str = ""
    courtesy_name: str = ""
    confidence: float
    
    @field_validator('confidence')
    @classmethod
    def validate_confidence(cls, v):
        if not 0 <= v <= 1:
            raise ValueError('confidence must be between 0 and 1')
        return v
    
    @field_validator('name', 'surname', 'given_name')
    @classmethod
    def validate_chinese_text(cls, v):
        if v and not all('\u4e00' <= char <= '\u9fff' for char in v if char.isalpha()):
            raise ValueError('name fields must contain valid Chinese characters')
        return v


class RelationshipModel(BaseModel):
    """关系数据模型"""
    person1: str
    person2: str
    relation_type: str
    confidence: float
    
    @field_validator('confidence')
    @classmethod
    def validate_confidence(cls, v):
        if not 0 <= v <= 1:
            raise ValueError('confidence must be between 0 and 1')
        return v
    
    @field_validator('person1', 'person2')
    @classmethod
    def validate_person_names(cls, v):
        if not v or not v.strip():
            raise ValueError('person names cannot be empty')
        return v.strip()
    
    @field_validator('relation_type')
    @classmethod
    def validate_relation_type(cls, v):
        valid_types = {
            'father', 'mother', 'son', 'daughter', 'spouse', 'concubine',
            'elder_brother', 'younger_brother', 'elder_sister', 'younger_sister',
            'grandfather', 'grandmother', 'grandson', 'granddaughter',
            'eldest_son', 'second_son', 'third_son', 'eldest_daughter',
            'husband', 'wife', 'brother', 'sister'
        }
        if v not in valid_types:
            raise ValueError(f'invalid relation_type: {v}')
        return v


class GenerationModel(BaseModel):
    """世代数据模型"""
    generation_number: int
    confidence: float
    
    @field_validator('generation_number')
    @classmethod
    def validate_generation(cls, v):
        if not 1 <= v <= 20:  # 假设最多20代
            raise ValueError('generation_number must be between 1 and 20')
        return v


class ValidationIssue:
    """验证问题"""
    def __init__(self, issue_type: str, severity: str, message: str, location: str = ""):
        self.issue_type = issue_type
        self.severity = severity  # error, warning, info
        self.message = message
        self.location = location
        self.timestamp = datetime.now().isoformat()
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": self.issue_type,
            "severity": self.severity,
            "message": self.message,
            "location": self.location,
            "timestamp": self.timestamp
        }


class DataValidator:
    """数据验证器"""
    
    def __init__(self):
        self.validation_rules = [
            self._validate_data_structure,
            self._validate_required_fields,
            self._validate_data_types,
            self._validate_business_logic,
            self._validate_relationships,
            self._validate_duplicates
        ]
        
        # 验证统计
        self.stats = {
            "files_validated": 0,
            "issues_found": 0,
            "errors": 0,
            "warnings": 0
        }
    
    def validate_file(self, file_path: str) -> Dict[str, Any]:
        """
        验证单个JSON文件
        
        Args:
            file_path: JSON文件路径
            
        Returns:
            验证结果字典
        """
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            return self.validate_data(data, source_file=Path(file_path).name)
            
        except json.JSONDecodeError as e:
            return {
                "status": "failed",
                "source_file": Path(file_path).name,
                "issues": [f"JSON格式错误: {str(e)}"],
                "error_count": 1,
                "warning_count": 0,
                "validated_at": datetime.now().isoformat()
            }
        except Exception as e:
            return {
                "status": "failed", 
                "source_file": Path(file_path).name,
                "issues": [f"验证异常: {str(e)}"],
                "error_count": 1,
                "warning_count": 0,
                "validated_at": datetime.now().isoformat()
            }
    
    def validate_data(self, data: Dict[str, Any], source_file: str = "") -> Dict[str, Any]:
        """
        验证提取的数据
        
        Args:
            data: 待验证的数据
            source_file: 源文件名
            
        Returns:
            验证结果
        """
        issues = []
        
        # 运行所有验证规则
        for rule in self.validation_rules:
            rule_issues = rule(data)
            issues.extend(rule_issues)
        
        # 统计问题
        errors = [issue for issue in issues if issue.severity == "error"]
        warnings = [issue for issue in issues if issue.severity == "warning"]
        
        # 更新统计信息
        self.stats["files_validated"] += 1
        self.stats["issues_found"] += len(issues)
        self.stats["errors"] += len(errors)
        self.stats["warnings"] += len(warnings)
        
        # 确定验证状态
        status = "passed" if not errors else "failed"
        
        result = {
            "status": status,
            "source_file": source_file,
            "issues": [issue.message for issue in issues],
            "detailed_issues": [issue.to_dict() for issue in issues],
            "error_count": len(errors),
            "warning_count": len(warnings),
            "validated_at": datetime.now().isoformat()
        }
        
        return result
    
    def _validate_data_structure(self, data: Dict[str, Any]) -> List[ValidationIssue]:
        """验证数据结构完整性"""
        issues = []
        
        # 检查必要的顶层字段
        required_fields = ["source_file", "extracted_at", "entities"]
        for field in required_fields:
            if field not in data:
                issues.append(ValidationIssue(
                    "structure", "error", f"缺少必要字段: {field}"
                ))
        
        # 检查entities结构
        if "entities" in data:
            entities = data["entities"]
            required_entity_fields = ["persons", "relationships", "generations"]
            
            for field in required_entity_fields:
                if field not in entities:
                    issues.append(ValidationIssue(
                        "structure", "error", f"entities缺少字段: {field}"
                    ))
        
        return issues
    
    def _validate_required_fields(self, data: Dict[str, Any]) -> List[ValidationIssue]:
        """验证必填字段"""
        issues = []
        
        entities = data.get("entities", {})
        
        # 验证人物必填字段
        persons = entities.get("persons", [])
        for i, person in enumerate(persons):
            if not person.get("name") and not person.get("courtesy_name"):
                issues.append(ValidationIssue(
                    "required_fields", "error", 
                    f"人物记录 {i+1} 缺少姓名或字号", f"persons[{i}]"
                ))
            
            if "confidence" not in person:
                issues.append(ValidationIssue(
                    "required_fields", "warning",
                    f"人物记录 {i+1} 缺少置信度信息", f"persons[{i}]"
                ))
        
        # 验证关系必填字段
        relationships = entities.get("relationships", [])
        for i, rel in enumerate(relationships):
            required_rel_fields = ["person1", "person2", "relation_type"]
            for field in required_rel_fields:
                if not rel.get(field):
                    issues.append(ValidationIssue(
                        "required_fields", "error",
                        f"关系记录 {i+1} 缺少字段: {field}", f"relationships[{i}]"
                    ))
        
        return issues
    
    def _validate_data_types(self, data: Dict[str, Any]) -> List[ValidationIssue]:
        """验证数据类型"""
        issues = []
        
        entities = data.get("entities", {})
        
        # 使用Pydantic模型验证人物数据
        persons = entities.get("persons", [])
        for i, person_data in enumerate(persons):
            try:
                PersonModel(**person_data)
            except ValidationError as e:
                for error in e.errors():
                    issues.append(ValidationIssue(
                        "data_type", "error",
                        f"人物记录 {i+1} 数据类型错误: {error['msg']}", 
                        f"persons[{i}].{error['loc'][0]}"
                    ))
        
        # 验证关系数据
        relationships = entities.get("relationships", [])
        for i, rel_data in enumerate(relationships):
            try:
                RelationshipModel(**rel_data)
            except ValidationError as e:
                for error in e.errors():
                    issues.append(ValidationIssue(
                        "data_type", "error",
                        f"关系记录 {i+1} 数据类型错误: {error['msg']}", 
                        f"relationships[{i}].{error['loc'][0]}"
                    ))
        
        # 验证世代数据
        generations = entities.get("generations", [])
        for i, gen_data in enumerate(generations):
            try:
                GenerationModel(**gen_data)
            except ValidationError as e:
                for error in e.errors():
                    issues.append(ValidationIssue(
                        "data_type", "error",
                        f"世代记录 {i+1} 数据类型错误: {error['msg']}", 
                        f"generations[{i}].{error['loc'][0]}"
                    ))
        
        return issues
    
    def _validate_business_logic(self, data: Dict[str, Any]) -> List[ValidationIssue]:
        """验证业务逻辑"""
        issues = []
        
        entities = data.get("entities", {})
        persons = entities.get("persons", [])
        relationships = entities.get("relationships", [])
        
        # 检查置信度合理性
        for i, person in enumerate(persons):
            confidence = person.get("confidence", 0)
            if confidence < 0.3:
                issues.append(ValidationIssue(
                    "business_logic", "warning",
                    f"人物记录 {i+1} 置信度过低 ({confidence:.2f})", f"persons[{i}]"
                ))
        
        # 检查关系的合理性
        for i, rel in enumerate(relationships):
            confidence = rel.get("confidence", 0)
            if confidence < 0.5:
                issues.append(ValidationIssue(
                    "business_logic", "warning",
                    f"关系记录 {i+1} 置信度过低 ({confidence:.2f})", f"relationships[{i}]"
                ))
            
            # 检查自指关系
            if rel.get("person1") == rel.get("person2"):
                issues.append(ValidationIssue(
                    "business_logic", "error",
                    f"关系记录 {i+1} 存在自指关系", f"relationships[{i}]"
                ))
        
        return issues
    
    def _validate_relationships(self, data: Dict[str, Any]) -> List[ValidationIssue]:
        """验证关系的一致性"""
        issues = []
        
        entities = data.get("entities", {})
        persons = entities.get("persons", [])
        relationships = entities.get("relationships", [])
        
        # 获取所有人物姓名
        person_names = set()
        for person in persons:
            if person.get("name"):
                person_names.add(person["name"])
        
        # 检查关系中的人物是否都存在
        for i, rel in enumerate(relationships):
            person1 = rel.get("person1", "")
            person2 = rel.get("person2", "")
            
            if person1 and person1 not in person_names:
                issues.append(ValidationIssue(
                    "relationship_consistency", "warning",
                    f"关系记录 {i+1} 中的人物 '{person1}' 未在人物列表中找到", 
                    f"relationships[{i}]"
                ))
            
            if person2 and person2 not in person_names:
                issues.append(ValidationIssue(
                    "relationship_consistency", "warning",
                    f"关系记录 {i+1} 中的人物 '{person2}' 未在人物列表中找到", 
                    f"relationships[{i}]"
                ))
        
        return issues
    
    def _validate_duplicates(self, data: Dict[str, Any]) -> List[ValidationIssue]:
        """检查重复数据"""
        issues = []
        
        entities = data.get("entities", {})
        persons = entities.get("persons", [])
        relationships = entities.get("relationships", [])
        
        # 检查重复人物
        seen_names = {}
        for i, person in enumerate(persons):
            name = person.get("name", "")
            if name:
                if name in seen_names:
                    issues.append(ValidationIssue(
                        "duplicates", "warning",
                        f"发现重复人物: {name} (位置: {seen_names[name]}, {i})", 
                        f"persons[{i}]"
                    ))
                else:
                    seen_names[name] = i
        
        # 检查重复关系
        seen_relationships = set()
        for i, rel in enumerate(relationships):
            person1 = rel.get("person1", "")
            person2 = rel.get("person2", "")
            relation_type = rel.get("relation_type", "")
            
            rel_key = (person1, person2, relation_type)
            if rel_key in seen_relationships:
                issues.append(ValidationIssue(
                    "duplicates", "warning",
                    f"发现重复关系: {person1} → {person2} ({relation_type})", 
                    f"relationships[{i}]"
                ))
            else:
                seen_relationships.add(rel_key)
        
        return issues
    
    def get_validation_summary(self) -> Dict[str, Any]:
        """获取验证统计摘要"""
        return self.stats.copy()
    
    def reset_stats(self):
        """重置验证统计"""
        self.stats = {
            "files_validated": 0,
            "issues_found": 0,
            "errors": 0,
            "warnings": 0
        }