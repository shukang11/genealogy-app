"""
OCR text extraction module
"""

import pytesseract
from PIL import Image, ImageEnhance, ImageFilter
from pathlib import Path
from datetime import datetime
import re


class OCRProcessor:
    """OCR文字提取处理器"""
    
    def __init__(self):
        # 配置Tesseract for中文
        self.config = '--oem 3 --psm 6 -l chi_sim+chi_tra'
        
    def extract_text(self, image_path: str) -> dict:
        """
        从图片中提取文字
        
        Args:
            image_path: 图片文件路径
            
        Returns:
            包含提取结果的字典
        """
        try:
            # 检查是否为文本文件 - 用于测试模式
            file_path = Path(image_path)
            if file_path.suffix.lower() == '.txt':
                return self._process_text_file(image_path)
            
            # 打开并预处理图像
            image = Image.open(image_path)
            processed_image = self._preprocess_image(image)
            
            # OCR文字识别
            raw_text = pytesseract.image_to_string(processed_image, config=self.config)
            
            # 获取详细信息（包含置信度）
            data = pytesseract.image_to_data(processed_image, config=self.config, output_type=pytesseract.Output.DICT)
            
            # 计算平均置信度
            confidences = [int(conf) for conf in data['conf'] if int(conf) > 0]
            avg_confidence = sum(confidences) / len(confidences) / 100 if confidences else 0
            
            # 清理文本
            cleaned_text = self._clean_text(raw_text)
            
            result = {
                "source_file": str(Path(image_path).name),
                "extracted_at": datetime.now().isoformat(),
                "ocr_confidence": round(avg_confidence, 3),
                "raw_text": raw_text,
                "cleaned_text": cleaned_text,
                "character_count": len(cleaned_text),
                "processing_info": {
                    "engine": "tesseract",
                    "config": self.config,
                    "image_size": image.size
                }
            }
            
            return result
            
        except Exception as e:
            return {
                "source_file": str(Path(image_path).name),
                "extracted_at": datetime.now().isoformat(),
                "error": str(e),
                "ocr_confidence": 0,
                "raw_text": "",
                "cleaned_text": "",
                "character_count": 0
            }
    
    def _preprocess_image(self, image: Image.Image) -> Image.Image:
        """
        图像预处理以提高OCR识别率
        
        Args:
            image: PIL图像对象
            
        Returns:
            处理后的图像
        """
        # 转换为灰度图像
        if image.mode != 'L':
            image = image.convert('L')
        
        # 增强对比度
        enhancer = ImageEnhance.Contrast(image)
        image = enhancer.enhance(2.0)
        
        # 增强锐度
        enhancer = ImageEnhance.Sharpness(image)
        image = enhancer.enhance(2.0)
        
        # 去噪
        image = image.filter(ImageFilter.MedianFilter())
        
        # 如果图像太小，进行放大
        width, height = image.size
        if width < 1000 or height < 1000:
            scale = max(1000 / width, 1000 / height)
            new_size = (int(width * scale), int(height * scale))
            image = image.resize(new_size, Image.Resampling.LANCZOS)
        
        return image
    
    def _clean_text(self, text: str) -> str:
        """
        清理OCR识别的文本
        
        Args:
            text: 原始OCR文本
            
        Returns:
            清理后的文本
        """
        if not text:
            return ""
        
        # 移除多余的空白字符
        text = re.sub(r'\s+', ' ', text.strip())
        
        # 移除常见的OCR错误字符
        text = re.sub(r'[^\u4e00-\u9fff\u3400-\u4dbf\w\s，。、；：""''（）【】《》〈〉「」『』]', '', text)
        
        # 修复常见的OCR识别错误
        corrections = {
            '0': '○',  # 数字0常被误识别
            '1': '一',  # 数字1和汉字一
            'o': '○',   # 字母o
            'O': '○',   # 字母O
        }
        
        # 只在中文语境中进行替换
        for wrong, correct in corrections.items():
            # 如果前后都是中文字符，进行替换
            text = re.sub(f'(?<=[\u4e00-\u9fff]){re.escape(wrong)}(?=[\u4e00-\u9fff])', correct, text)
        
        return text.strip()
    
    def extract_with_coordinates(self, image_path: str) -> dict:
        """
        提取文字及其坐标信息
        
        Args:
            image_path: 图片文件路径
            
        Returns:
            包含文字和坐标的详细信息
        """
        try:
            image = Image.open(image_path)
            processed_image = self._preprocess_image(image)
            
            # 获取详细的OCR数据
            data = pytesseract.image_to_data(processed_image, config=self.config, output_type=pytesseract.Output.DICT)
            
            # 提取文字块
            text_blocks = []
            for i in range(len(data['text'])):
                if int(data['conf'][i]) > 30:  # 置信度阈值
                    text_block = {
                        'text': data['text'][i].strip(),
                        'confidence': int(data['conf'][i]) / 100,
                        'bbox': {
                            'left': data['left'][i],
                            'top': data['top'][i], 
                            'width': data['width'][i],
                            'height': data['height'][i]
                        }
                    }
                    if text_block['text']:  # 只保留非空文本
                        text_blocks.append(text_block)
            
            # 按从上到下，从左到右排序
            text_blocks.sort(key=lambda x: (x['bbox']['top'], x['bbox']['left']))
            
            # 组合完整文本
            full_text = ' '.join([block['text'] for block in text_blocks])
            cleaned_text = self._clean_text(full_text)
            
            result = {
                "source_file": str(Path(image_path).name),
                "extracted_at": datetime.now().isoformat(),
                "cleaned_text": cleaned_text,
                "text_blocks": text_blocks,
                "block_count": len(text_blocks),
                "average_confidence": sum([block['confidence'] for block in text_blocks]) / len(text_blocks) if text_blocks else 0
            }
            
            return result
            
        except Exception as e:
            return {
                "source_file": str(Path(image_path).name),
                "extracted_at": datetime.now().isoformat(),
                "error": str(e),
                "cleaned_text": "",
                "text_blocks": [],
                "block_count": 0,
                "average_confidence": 0
            }
    
    def _process_text_file(self, text_path: str) -> dict:
        """
        处理文本文件 - 用于测试模式
        
        Args:
            text_path: 文本文件路径
            
        Returns:
            模拟OCR结果的字典
        """
        try:
            with open(text_path, 'r', encoding='utf-8') as f:
                raw_text = f.read()
            
            # 清理文本
            cleaned_text = self._clean_text(raw_text)
            
            result = {
                "source_file": str(Path(text_path).name),
                "extracted_at": datetime.now().isoformat(),
                "ocr_confidence": 0.95,  # 文本文件模拟高置信度
                "raw_text": raw_text,
                "cleaned_text": cleaned_text,
                "processing_method": "text_file_simulation"
            }
            
            return result
            
        except Exception as e:
            return {
                "source_file": str(Path(text_path).name),
                "extracted_at": datetime.now().isoformat(),
                "error": f"文本文件处理错误: {str(e)}",
                "ocr_confidence": 0,
                "raw_text": "",
                "cleaned_text": "",
                "processing_method": "text_file_simulation"
            }