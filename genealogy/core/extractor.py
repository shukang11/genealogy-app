"""
Entity extraction module for genealogy data
"""

import re
import jieba
from datetime import datetime
from typing import List, Dict, Any, Tuple
import json


class EntityExtractor:
    """实体提取器 - 从文本中识别人物和关系"""
    
    def __init__(self):
        # 中文姓氏列表 (常见姓氏)
        self.common_surnames = {
            '赵', '钱', '孙', '李', '周', '吴', '郑', '王', '冯', '陈', '褚', '卫', '蒋', '沈', '韩', '杨',
            '朱', '秦', '尤', '许', '何', '吕', '施', '张', '孔', '曹', '严', '华', '金', '魏', '陶', '姜',
            '戚', '谢', '邹', '喻', '柏', '水', '窦', '章', '云', '苏', '潘', '葛', '奚', '范', '彭', '郎',
            '鲁', '韦', '昌', '马', '苗', '凤', '花', '方', '俞', '任', '袁', '柳', '酆', '鲍', '史', '唐',
            '费', '廉', '岑', '薛', '雷', '贺', '倪', '汤', '滕', '殷', '罗', '毕', '郝', '邬', '安', '常'
        }
        
        # 世代标识词
        self.generation_keywords = ['第', '世', '代', '辈', '房']
        
        # 关系词典
        self.relationship_keywords = {
            # 父系关系
            '父': ('father', 1.0),
            '爸': ('father', 0.9),
            '爹': ('father', 0.8),
            '严父': ('father', 0.9),
            
            # 母系关系  
            '母': ('mother', 1.0),
            '妈': ('mother', 0.9),
            '娘': ('mother', 0.8),
            '慈母': ('mother', 0.9),
            
            # 配偶关系
            '妻': ('spouse', 1.0),
            '妾': ('concubine', 0.9),
            '夫': ('spouse', 1.0),
            '夫人': ('spouse', 0.9),
            '配': ('spouse', 0.8),
            '娶': ('spouse', 0.7),
            '嫁': ('spouse', 0.7),
            
            # 子女关系
            '子': ('son', 1.0),
            '女': ('daughter', 1.0),
            '儿': ('son', 0.9),
            '长子': ('eldest_son', 0.95),
            '次子': ('second_son', 0.95),
            '三子': ('third_son', 0.95),
            '长女': ('eldest_daughter', 0.95),
            
            # 兄弟姐妹
            '兄': ('elder_brother', 1.0),
            '弟': ('younger_brother', 1.0), 
            '姐': ('elder_sister', 1.0),
            '妹': ('younger_sister', 1.0),
            '兄弟': ('brother', 0.8),
            '姐妹': ('sister', 0.8),
            
            # 其他亲属
            '祖父': ('grandfather', 1.0),
            '祖母': ('grandmother', 1.0),
            '外祖父': ('maternal_grandfather', 1.0),
            '外祖母': ('maternal_grandmother', 1.0),
            '孙': ('grandson', 1.0),
            '孙女': ('granddaughter', 1.0),
            '侄': ('nephew', 0.9),
            '侄女': ('niece', 0.9),
        }
        
        # 字号标识词
        self.courtesy_name_keywords = ['字', '号', '别名', '又名', '别号']
        
        # 时间词
        self.time_keywords = {
            # 朝代
            '明朝': ('明朝', 'dynasty'),
            '清朝': ('清朝', 'dynasty'), 
            '民国': ('民国', 'era'),
            
            # 年号 (部分常见的)
            '康熙': ('康熙', 'reign'),
            '雍正': ('雍正', 'reign'),
            '乾隆': ('乾隆', 'reign'),
            '嘉庆': ('嘉庆', 'reign'),
            '道光': ('道光', 'reign'),
            '咸丰': ('咸丰', 'reign'),
            '同治': ('同治', 'reign'),
            '光绪': ('光绪', 'reign'),
            '宣统': ('宣统', 'reign'),
        }
        
        # 初始化jieba分词，设置缓存目录到工作区
        import tempfile
        import os
        
        # 设置jieba缓存到项目目录
        jieba_cache_dir = Path("data/.jieba_cache")
        jieba_cache_dir.mkdir(exist_ok=True)
        
        # 设置jieba缓存文件路径
        jieba.dt.cache_file = str(jieba_cache_dir / "jieba.cache")
        jieba.initialize()
    
    def extract_entities(self, ocr_result: dict) -> dict:
        """
        从OCR结果中提取实体
        
        Args:
            ocr_result: OCR处理结果
            
        Returns:
            提取的实体数据
        """
        text = ocr_result.get('cleaned_text', '')
        if not text:
            return self._empty_result(ocr_result)
        
        # 使用jieba分词
        words = list(jieba.cut(text))
        
        # 提取各类实体
        persons = self._extract_persons(text, words)
        relationships = self._extract_relationships(text, persons)
        generations = self._extract_generations(text)
        time_info = self._extract_time_info(text)
        
        result = {
            "source_file": ocr_result.get('source_file', ''),
            "extracted_at": datetime.now().isoformat(),
            "ocr_confidence": ocr_result.get('ocr_confidence', 0),
            "raw_text": ocr_result.get('raw_text', ''),
            "cleaned_text": text,
            "entities": {
                "persons": persons,
                "relationships": relationships,
                "generations": generations,
                "time_info": time_info
            },
            "extraction_stats": {
                "person_count": len(persons),
                "relationship_count": len(relationships),
                "word_count": len(words)
            },
            "validation_status": "pending"
        }
        
        return result
    
    def _extract_persons(self, text: str, words: List[str]) -> List[Dict[str, Any]]:
        """提取人物信息"""
        persons = []
        
        # 1. 基于姓氏的人名识别
        surname_persons = self._extract_by_surnames(text)
        persons.extend(surname_persons)
        
        # 2. 基于字号的识别
        courtesy_persons = self._extract_by_courtesy_names(text)
        persons.extend(courtesy_persons)
        
        # 3. 基于模式匹配的识别
        pattern_persons = self._extract_by_patterns(text)
        persons.extend(pattern_persons)
        
        # 去重和合并
        persons = self._merge_duplicate_persons(persons)
        
        return persons
    
    def _extract_by_surnames(self, text: str) -> List[Dict[str, Any]]:
        """基于姓氏提取人名"""
        persons = []
        
        # 匹配 "姓+1-3个字" 的模式
        for surname in self.common_surnames:
            pattern = f'{surname}[\\u4e00-\\u9fff]{{1,3}}'
            matches = re.finditer(pattern, text)
            
            for match in matches:
                name = match.group()
                start_pos = match.start()
                
                # 检查上下文，提高置信度
                context = text[max(0, start_pos-10):start_pos+len(name)+10]
                confidence = self._calculate_name_confidence(name, context)
                
                if confidence > 0.5:  # 置信度阈值
                    person = {
                        "name": name,
                        "surname": surname,
                        "given_name": name[1:],
                        "confidence": confidence,
                        "position": start_pos,
                        "context": context,
                        "extraction_method": "surname_based"
                    }
                    persons.append(person)
        
        return persons
    
    def _extract_by_courtesy_names(self, text: str) -> List[Dict[str, Any]]:
        """提取字号信息"""
        persons = []
        
        for keyword in self.courtesy_name_keywords:
            # 匹配 "字+名字" 的模式
            pattern = f'{keyword}([\\u4e00-\\u9fff]{{1,3}})'
            matches = re.finditer(pattern, text)
            
            for match in matches:
                courtesy_name = match.group(1)
                start_pos = match.start()
                
                person = {
                    "courtesy_name": courtesy_name,
                    "confidence": 0.9,
                    "position": start_pos,
                    "extraction_method": "courtesy_name"
                }
                persons.append(person)
        
        return persons
    
    def _extract_by_patterns(self, text: str) -> List[Dict[str, Any]]:
        """基于特定模式提取人名"""
        persons = []
        
        # 模式1: "某某某，字某某" 
        pattern1 = r'([\\u4e00-\\u9fff]{2,4})，?字([\\u4e00-\\u9fff]{1,3})'
        matches = re.finditer(pattern1, text)
        for match in matches:
            name = match.group(1)
            courtesy = match.group(2)
            person = {
                "name": name,
                "courtesy_name": courtesy,
                "confidence": 0.95,
                "position": match.start(),
                "extraction_method": "pattern_name_courtesy"
            }
            persons.append(person)
        
        # 模式2: "生子某某" 
        pattern2 = r'生[子女]([\\u4e00-\\u9fff]{2,4})'
        matches = re.finditer(pattern2, text)
        for match in matches:
            name = match.group(1)
            person = {
                "name": name,
                "confidence": 0.8,
                "position": match.start(),
                "extraction_method": "pattern_birth"
            }
            persons.append(person)
        
        return persons
    
    def _extract_relationships(self, text: str, persons: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """提取人物关系"""
        relationships = []
        
        # 为每个识别的人物寻找关系
        for person in persons:
            person_name = person.get('name', '')
            if not person_name:
                continue
            
            # 在文本中查找与该人物相关的关系
            person_relationships = self._find_relationships_for_person(text, person_name, person.get('position', 0))
            relationships.extend(person_relationships)
        
        return relationships
    
    def _find_relationships_for_person(self, text: str, person_name: str, person_pos: int) -> List[Dict[str, Any]]:
        """为特定人物查找关系"""
        relationships = []
        
        # 在人名前后一定范围内查找关系词
        search_range = 50  # 字符范围
        start_pos = max(0, person_pos - search_range)
        end_pos = min(len(text), person_pos + len(person_name) + search_range)
        context = text[start_pos:end_pos]
        
        # 查找关系关键词
        for keyword, (relation_type, confidence) in self.relationship_keywords.items():
            if keyword in context:
                # 尝试找到关系中的另一个人物
                related_person = self._find_related_person(context, keyword, person_name)
                
                if related_person:
                    relationship = {
                        "person1": person_name,
                        "person2": related_person,
                        "relation_type": relation_type,
                        "relation_keyword": keyword,
                        "confidence": confidence * 0.9,  # 稍微降低置信度
                        "context": context,
                        "extraction_method": "keyword_based"
                    }
                    relationships.append(relationship)
        
        return relationships
    
    def _find_related_person(self, context: str, relation_keyword: str, main_person: str) -> str:
        """在关系上下文中找到相关的人物"""
        # 简单的启发式方法：在关系词附近查找可能的姓名
        keyword_pos = context.find(relation_keyword)
        
        # 在关系词前后查找姓名模式
        before_text = context[:keyword_pos]
        after_text = context[keyword_pos + len(relation_keyword):]
        
        # 查找可能的姓名 (姓氏+1-3个字)
        for surname in self.common_surnames:
            name_pattern = f'{surname}[\\u4e00-\\u9fff]{{1,3}}'
            
            # 在关系词之前查找
            matches = list(re.finditer(name_pattern, before_text))
            if matches:
                candidate = matches[-1].group()  # 取最后一个匹配
                if candidate != main_person:
                    return candidate
            
            # 在关系词之后查找
            matches = list(re.finditer(name_pattern, after_text))
            if matches:
                candidate = matches[0].group()  # 取第一个匹配
                if candidate != main_person:
                    return candidate
        
        return ""
    
    def _extract_generations(self, text: str) -> List[Dict[str, Any]]:
        """提取世代信息"""
        generations = []
        
        # 匹配世代模式，如 "第五世", "第3代" 等
        pattern = r'第([一二三四五六七八九十\\d]+)[世代辈]'
        matches = re.finditer(pattern, text)
        
        for match in matches:
            gen_text = match.group(1)
            gen_number = self._chinese_number_to_int(gen_text)
            
            generation = {
                "generation_text": match.group(0),
                "generation_number": gen_number,
                "confidence": 0.95,
                "position": match.start()
            }
            generations.append(generation)
        
        return generations
    
    def _extract_time_info(self, text: str) -> List[Dict[str, Any]]:
        """提取时间信息"""
        time_info = []
        
        # 查找年号和朝代
        for keyword, (period_name, period_type) in self.time_keywords.items():
            if keyword in text:
                # 查找年份信息
                pattern = f'{keyword}([一二三四五六七八九十\\d]+年)?'
                matches = re.finditer(pattern, text)
                
                for match in matches:
                    time_entry = {
                        "period_name": period_name,
                        "period_type": period_type,
                        "text_match": match.group(0),
                        "confidence": 0.9,
                        "position": match.start()
                    }
                    time_info.append(time_entry)
        
        return time_info
    
    def _calculate_name_confidence(self, name: str, context: str) -> float:
        """计算人名的置信度"""
        confidence = 0.5  # 基础置信度
        
        # 长度因素
        if 2 <= len(name) <= 4:
            confidence += 0.2
        
        # 上下文因素
        context_keywords = ['生于', '字', '号', '父', '母', '子', '女', '妻', '夫']
        for keyword in context_keywords:
            if keyword in context:
                confidence += 0.1
                break
        
        # 避免常见非人名词汇
        non_name_words = {'年间', '时期', '地方', '事情', '东西', '方面', '情况', '地区'}
        if name in non_name_words:
            confidence -= 0.3
        
        return min(1.0, max(0.0, confidence))
    
    def _chinese_number_to_int(self, chinese_num: str) -> int:
        """将中文数字转换为阿拉伯数字"""
        chinese_numbers = {
            '一': 1, '二': 2, '三': 3, '四': 4, '五': 5,
            '六': 6, '七': 7, '八': 8, '九': 9, '十': 10
        }
        
        # 如果已经是阿拉伯数字
        if chinese_num.isdigit():
            return int(chinese_num)
        
        # 简单的中文数字转换（支持一到十）
        if chinese_num in chinese_numbers:
            return chinese_numbers[chinese_num]
        
        # 处理 "十X" 的情况
        if chinese_num.startswith('十') and len(chinese_num) == 2:
            return 10 + chinese_numbers.get(chinese_num[1], 0)
        
        # 处理 "X十" 的情况  
        if chinese_num.endswith('十') and len(chinese_num) == 2:
            return chinese_numbers.get(chinese_num[0], 0) * 10
        
        return 0  # 无法识别时返回0
    
    def _merge_duplicate_persons(self, persons: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """合并重复的人物记录"""
        if not persons:
            return []
        
        merged = []
        used_indices = set()
        
        for i, person1 in enumerate(persons):
            if i in used_indices:
                continue
            
            # 查找可能的重复项
            for j, person2 in enumerate(persons[i+1:], i+1):
                if j in used_indices:
                    continue
                
                # 检查是否为同一人
                if self._is_same_person(person1, person2):
                    # 合并信息
                    person1 = self._merge_person_info(person1, person2)
                    used_indices.add(j)
            
            merged.append(person1)
            used_indices.add(i)
        
        return merged
    
    def _is_same_person(self, person1: Dict[str, Any], person2: Dict[str, Any]) -> bool:
        """判断两个人物记录是否为同一人"""
        name1 = person1.get('name', '')
        name2 = person2.get('name', '')
        courtesy1 = person1.get('courtesy_name', '')
        courtesy2 = person2.get('courtesy_name', '')
        
        # 如果有相同的姓名
        if name1 and name2 and name1 == name2:
            return True
        
        # 如果一个有姓名，另一个有字号，且位置相近
        if (name1 and courtesy2) or (courtesy1 and name2):
            pos1 = person1.get('position', 0)
            pos2 = person2.get('position', 0)
            if abs(pos1 - pos2) < 20:  # 位置相近
                return True
        
        return False
    
    def _merge_person_info(self, person1: Dict[str, Any], person2: Dict[str, Any]) -> Dict[str, Any]:
        """合并两个人物的信息"""
        merged = person1.copy()
        
        # 合并字段
        for key, value in person2.items():
            if key not in merged or not merged[key]:
                merged[key] = value
            elif key == 'confidence':
                # 取较高的置信度
                merged[key] = max(merged[key], value)
        
        # 标记为合并记录
        merged['merged_from'] = [person1.get('extraction_method', ''), person2.get('extraction_method', '')]
        
        return merged
    
    def _empty_result(self, ocr_result: dict) -> dict:
        """返回空的提取结果"""
        return {
            "source_file": ocr_result.get('source_file', ''),
            "extracted_at": datetime.now().isoformat(),
            "ocr_confidence": ocr_result.get('ocr_confidence', 0),
            "raw_text": ocr_result.get('raw_text', ''),
            "cleaned_text": "",
            "entities": {
                "persons": [],
                "relationships": [],
                "generations": [],
                "time_info": []
            },
            "extraction_stats": {
                "person_count": 0,
                "relationship_count": 0,
                "word_count": 0
            },
            "validation_status": "empty_input"
        }