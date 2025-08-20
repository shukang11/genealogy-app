"""
Text processing utilities
"""

import re
from typing import List, Dict, Any


def clean_chinese_text(text: str) -> str:
    """
    清理中文文本
    
    Args:
        text: 原始文本
        
    Returns:
        清理后的文本
    """
    if not text:
        return ""
    
    # 移除多余的空白字符
    text = re.sub(r'\s+', ' ', text.strip())
    
    # 移除特殊字符，保留中文、英文、数字和常用标点
    text = re.sub(r'[^\u4e00-\u9fff\u3400-\u4dbf\w\s，。、；：""''（）【】《》〈〉「」『』]', '', text)
    
    return text.strip()


def extract_chinese_names(text: str) -> List[str]:
    """
    从文本中提取可能的中文姓名
    
    Args:
        text: 输入文本
        
    Returns:
        可能的姓名列表
    """
    # 常见中文姓氏
    surnames = {
        '赵', '钱', '孙', '李', '周', '吴', '郑', '王', '冯', '陈', '褚', '卫', '蒋', '沈', '韩', '杨',
        '朱', '秦', '尤', '许', '何', '吕', '施', '张', '孔', '曹', '严', '华', '金', '魏', '陶', '姜',
        '戚', '谢', '邹', '喻', '柏', '水', '窦', '章', '云', '苏', '潘', '葛', '奚', '范', '彭', '郎',
        '鲁', '韦', '昌', '马', '苗', '凤', '花', '方', '俞', '任', '袁', '柳', '酆', '鲍', '史', '唐',
        '费', '廉', '岑', '薛', '雷', '贺', '倪', '汤', '滕', '殷', '罗', '毕', '郝', '邬', '安', '常'
    }
    
    names = []
    
    # 匹配姓氏+1-3个中文字符的模式
    for surname in surnames:
        pattern = f'{surname}[\\u4e00-\\u9fff]{{1,3}}'
        matches = re.findall(pattern, text)
        names.extend(matches)
    
    return list(set(names))  # 去重


def normalize_chinese_numbers(text: str) -> str:
    """
    将中文数字转换为阿拉伯数字
    
    Args:
        text: 包含中文数字的文本
        
    Returns:
        转换后的文本
    """
    chinese_to_arabic = {
        '一': '1', '二': '2', '三': '3', '四': '4', '五': '5',
        '六': '6', '七': '7', '八': '8', '九': '9', '十': '10'
    }
    
    result = text
    for chinese, arabic in chinese_to_arabic.items():
        result = result.replace(chinese, arabic)
    
    return result


def extract_generation_info(text: str) -> List[Dict[str, Any]]:
    """
    提取世代信息
    
    Args:
        text: 输入文本
        
    Returns:
        世代信息列表
    """
    generations = []
    
    # 匹配 "第X世", "第X代" 等模式
    pattern = r'第([一二三四五六七八九十\d]+)[世代辈]'
    matches = re.finditer(pattern, text)
    
    for match in matches:
        gen_text = match.group(1)
        
        # 转换中文数字为阿拉伯数字
        gen_number = chinese_number_to_int(gen_text)
        
        if gen_number > 0:
            generations.append({
                'text': match.group(0),
                'number': gen_number,
                'position': match.start()
            })
    
    return generations


def chinese_number_to_int(chinese_num: str) -> int:
    """
    将中文数字转换为整数
    
    Args:
        chinese_num: 中文数字字符串
        
    Returns:
        整数值
    """
    if chinese_num.isdigit():
        return int(chinese_num)
    
    chinese_numbers = {
        '一': 1, '二': 2, '三': 3, '四': 4, '五': 5,
        '六': 6, '七': 7, '八': 8, '九': 9, '十': 10
    }
    
    if chinese_num in chinese_numbers:
        return chinese_numbers[chinese_num]
    
    # 处理复合数字，如 "十五" = 15
    if len(chinese_num) == 2:
        if chinese_num[0] == '十':
            return 10 + chinese_numbers.get(chinese_num[1], 0)
        elif chinese_num[1] == '十':
            return chinese_numbers.get(chinese_num[0], 0) * 10
    
    return 0


def segment_text_by_punctuation(text: str) -> List[str]:
    """
    按标点符号分割文本
    
    Args:
        text: 输入文本
        
    Returns:
        分割后的文本片段列表
    """
    # 中文标点符号
    punctuation = r'[，。、；：！？""''（）【】《》〈〉「」『』]'
    
    # 分割文本
    segments = re.split(punctuation, text)
    
    # 清理空白片段
    segments = [seg.strip() for seg in segments if seg.strip()]
    
    return segments


def detect_relationship_keywords(text: str) -> List[Dict[str, Any]]:
    """
    检测文本中的关系关键词
    
    Args:
        text: 输入文本
        
    Returns:
        关系关键词信息列表
    """
    relationship_keywords = {
        '父': 'father',
        '母': 'mother', 
        '子': 'son',
        '女': 'daughter',
        '妻': 'wife',
        '夫': 'husband',
        '兄': 'elder_brother',
        '弟': 'younger_brother',
        '姐': 'elder_sister',
        '妹': 'younger_sister'
    }
    
    found_keywords = []
    
    for keyword, relation_type in relationship_keywords.items():
        if keyword in text:
            # 找到所有出现位置
            positions = [m.start() for m in re.finditer(re.escape(keyword), text)]
            
            for pos in positions:
                found_keywords.append({
                    'keyword': keyword,
                    'relation_type': relation_type,
                    'position': pos
                })
    
    return found_keywords