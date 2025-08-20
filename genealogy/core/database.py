"""
Database management module for genealogy data
"""

import sqlite3
import json
from pathlib import Path
from typing import Dict, List, Any, Optional
from datetime import datetime
import uuid


class DatabaseManager:
    """SQLite数据库管理器"""
    
    def __init__(self, db_path: str = ":memory:"):
        """
        初始化数据库管理器
        
        Args:
            db_path: 数据库路径，默认使用内存数据库 ":memory:"
                    传入具体路径使用文件数据库
        """
        if db_path == ":memory:":
            self.db_path = db_path
            self.use_memory = True
            # 为内存数据库保持持久连接
            self._memory_conn = sqlite3.connect(":memory:")
        else:
            self.db_path = Path(db_path)
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
            self.use_memory = False
            self._memory_conn = None
    
    def _get_connection(self):
        """获取数据库连接"""
        if self.use_memory and self._memory_conn:
            return self._memory_conn
        else:
            return sqlite3.connect(self.db_path)
    
    def initialize_database(self):
        """初始化数据库结构"""
        if self.use_memory:
            conn = self._memory_conn
            conn.executescript(self._get_schema_sql())
        else:
            with sqlite3.connect(self.db_path) as conn:
                conn.executescript(self._get_schema_sql())
    
    def _get_schema_sql(self):
        """返回数据库schema SQL"""
        return """
            -- 人物表
            CREATE TABLE IF NOT EXISTS persons (
                id TEXT PRIMARY KEY,
                name TEXT,
                surname TEXT,
                given_name TEXT,
                courtesy_name TEXT,
                generation INTEGER,
                confidence REAL,
                extraction_method TEXT,
                source_file TEXT,
                raw_data TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            
            -- 关系表
            CREATE TABLE IF NOT EXISTS relationships (
                id TEXT PRIMARY KEY,
                person1_id TEXT,
                person2_id TEXT,
                person1_name TEXT,
                person2_name TEXT,
                relation_type TEXT,
                relation_keyword TEXT,
                confidence REAL,
                source_file TEXT,
                raw_data TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (person1_id) REFERENCES persons(id),
                FOREIGN KEY (person2_id) REFERENCES persons(id)
            );
            
            -- 世代信息表
            CREATE TABLE IF NOT EXISTS generations (
                id TEXT PRIMARY KEY,
                generation_number INTEGER,
                generation_text TEXT,
                confidence REAL,
                source_file TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            
            -- 时间信息表
            CREATE TABLE IF NOT EXISTS time_info (
                id TEXT PRIMARY KEY,
                period_name TEXT,
                period_type TEXT,
                text_match TEXT,
                confidence REAL,
                source_file TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            
            -- 处理记录表 (跟踪文件处理状态)
            CREATE TABLE IF NOT EXISTS processing_records (
                id TEXT PRIMARY KEY,
                source_file TEXT UNIQUE,
                file_path TEXT,
                processing_stage TEXT,
                ocr_confidence REAL,
                validation_status TEXT,
                issues_count INTEGER,
                processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                data_json TEXT
            );
            
            -- 创建索引
            CREATE INDEX IF NOT EXISTS idx_persons_name ON persons(name);
            CREATE INDEX IF NOT EXISTS idx_persons_surname ON persons(surname);
            CREATE INDEX IF NOT EXISTS idx_relationships_person1 ON relationships(person1_name);
            CREATE INDEX IF NOT EXISTS idx_relationships_person2 ON relationships(person2_name);
            CREATE INDEX IF NOT EXISTS idx_generations_number ON generations(generation_number);
            CREATE INDEX IF NOT EXISTS idx_processing_source ON processing_records(source_file);
        """
    
    def import_validated_data(self, data_file: str) -> Dict[str, Any]:
        """
        导入验证通过的数据到数据库
        
        Args:
            data_file: 验证通过的JSON数据文件路径
            
        Returns:
            导入结果统计
        """
        try:
            with open(data_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            source_file = data.get("source_file", Path(data_file).name)
            
            # 检查是否已处理过该文件
            if self._is_file_processed(source_file):
                return {
                    "status": "skipped",
                    "message": f"文件 {source_file} 已处理过",
                    "imported_persons": 0,
                    "imported_relationships": 0
                }
            
            if self.use_memory:
                conn = self._memory_conn
                conn.execute("BEGIN TRANSACTION")
            else:
                conn = sqlite3.connect(self.db_path)
                conn.execute("BEGIN TRANSACTION")
                
            try:
                # 导入数据
                persons_imported = self._import_persons(conn, data)
                relationships_imported = self._import_relationships(conn, data)
                generations_imported = self._import_generations(conn, data)
                time_info_imported = self._import_time_info(conn, data)
                
                # 记录处理信息
                self._record_processing_info(conn, data, data_file)
                
                conn.execute("COMMIT")
                
                # 只在文件数据库时关闭连接
                if not self.use_memory:
                    conn.close()
                
                return {
                    "status": "success",
                    "source_file": source_file,
                    "imported_persons": persons_imported,
                    "imported_relationships": relationships_imported,
                    "imported_generations": generations_imported,
                    "imported_time_info": time_info_imported
                }
                
            except Exception as e:
                conn.execute("ROLLBACK")
                if not self.use_memory:
                    conn.close()
                raise e
                    
        except Exception as e:
            return {
                "status": "error",
                "message": str(e),
                "imported_persons": 0,
                "imported_relationships": 0
            }
    
    def _is_file_processed(self, source_file: str) -> bool:
        """检查文件是否已经处理过"""
        try:
            conn = self._get_connection()
            cursor = conn.execute(
                "SELECT COUNT(*) FROM processing_records WHERE source_file = ?",
                (source_file,)
            )
            result = cursor.fetchone()[0] > 0
            if not self.use_memory:
                conn.close()
            return result
        except sqlite3.OperationalError:
            # 如果表不存在，则认为文件未处理过
            return False
    
    def _import_persons(self, conn: sqlite3.Connection, data: Dict[str, Any]) -> int:
        """导入人物数据"""
        entities = data.get("entities", {})
        persons = entities.get("persons", [])
        source_file = data.get("source_file", "")
        
        imported_count = 0
        
        for person in persons:
            person_id = str(uuid.uuid4())
            
            # 检查是否已存在相同人物
            existing_id = self._find_existing_person(conn, person)
            if existing_id:
                # 更新现有记录
                self._update_person(conn, existing_id, person, source_file)
            else:
                # 插入新记录
                conn.execute("""
                    INSERT INTO persons (
                        id, name, surname, given_name, courtesy_name,
                        confidence, extraction_method, source_file, raw_data
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    person_id,
                    person.get("name", ""),
                    person.get("surname", ""),
                    person.get("given_name", ""),
                    person.get("courtesy_name", ""),
                    person.get("confidence", 0),
                    person.get("extraction_method", ""),
                    source_file,
                    json.dumps(person, ensure_ascii=False)
                ))
                imported_count += 1
        
        return imported_count
    
    def _import_relationships(self, conn: sqlite3.Connection, data: Dict[str, Any]) -> int:
        """导入关系数据"""
        entities = data.get("entities", {})
        relationships = entities.get("relationships", [])
        source_file = data.get("source_file", "")
        
        imported_count = 0
        
        for rel in relationships:
            rel_id = str(uuid.uuid4())
            
            # 查找相关人物的ID
            person1_id = self._find_person_id_by_name(conn, rel.get("person1", ""))
            person2_id = self._find_person_id_by_name(conn, rel.get("person2", ""))
            
            conn.execute("""
                INSERT INTO relationships (
                    id, person1_id, person2_id, person1_name, person2_name,
                    relation_type, relation_keyword, confidence, source_file, raw_data
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                rel_id,
                person1_id,
                person2_id,
                rel.get("person1", ""),
                rel.get("person2", ""),
                rel.get("relation_type", ""),
                rel.get("relation_keyword", ""),
                rel.get("confidence", 0),
                source_file,
                json.dumps(rel, ensure_ascii=False)
            ))
            imported_count += 1
        
        return imported_count
    
    def _import_generations(self, conn: sqlite3.Connection, data: Dict[str, Any]) -> int:
        """导入世代数据"""
        entities = data.get("entities", {})
        generations = entities.get("generations", [])
        source_file = data.get("source_file", "")
        
        imported_count = 0
        
        for gen in generations:
            gen_id = str(uuid.uuid4())
            
            conn.execute("""
                INSERT INTO generations (
                    id, generation_number, generation_text, confidence, source_file
                ) VALUES (?, ?, ?, ?, ?)
            """, (
                gen_id,
                gen.get("generation_number", 0),
                gen.get("generation_text", ""),
                gen.get("confidence", 0),
                source_file
            ))
            imported_count += 1
        
        return imported_count
    
    def _import_time_info(self, conn: sqlite3.Connection, data: Dict[str, Any]) -> int:
        """导入时间信息"""
        entities = data.get("entities", {})
        time_info = entities.get("time_info", [])
        source_file = data.get("source_file", "")
        
        imported_count = 0
        
        for time_item in time_info:
            time_id = str(uuid.uuid4())
            
            conn.execute("""
                INSERT INTO time_info (
                    id, period_name, period_type, text_match, confidence, source_file
                ) VALUES (?, ?, ?, ?, ?, ?)
            """, (
                time_id,
                time_item.get("period_name", ""),
                time_item.get("period_type", ""),
                time_item.get("text_match", ""),
                time_item.get("confidence", 0),
                source_file
            ))
            imported_count += 1
        
        return imported_count
    
    def _record_processing_info(self, conn: sqlite3.Connection, data: Dict[str, Any], data_file: str):
        """记录处理信息"""
        record_id = str(uuid.uuid4())
        
        conn.execute("""
            INSERT INTO processing_records (
                id, source_file, file_path, processing_stage, ocr_confidence,
                validation_status, data_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            record_id,
            data.get("source_file", ""),
            str(data_file),
            "imported",
            data.get("ocr_confidence", 0),
            data.get("validation_status", "pending"),
            json.dumps(data, ensure_ascii=False)
        ))
    
    def _find_existing_person(self, conn: sqlite3.Connection, person: Dict[str, Any]) -> Optional[str]:
        """查找是否存在相同人物"""
        name = person.get("name", "")
        courtesy_name = person.get("courtesy_name", "")
        
        if name:
            cursor = conn.execute("SELECT id FROM persons WHERE name = ?", (name,))
            result = cursor.fetchone()
            if result:
                return result[0]
        
        if courtesy_name:
            cursor = conn.execute("SELECT id FROM persons WHERE courtesy_name = ?", (courtesy_name,))
            result = cursor.fetchone()
            if result:
                return result[0]
        
        return None
    
    def _find_person_id_by_name(self, conn: sqlite3.Connection, name: str) -> Optional[str]:
        """通过姓名查找人物ID"""
        if not name:
            return None
        
        cursor = conn.execute(
            "SELECT id FROM persons WHERE name = ? OR courtesy_name = ?", 
            (name, name)
        )
        result = cursor.fetchone()
        return result[0] if result else None
    
    def _update_person(self, conn: sqlite3.Connection, person_id: str, 
                      person_data: Dict[str, Any], source_file: str):
        """更新现有人物记录"""
        conn.execute("""
            UPDATE persons SET
                surname = COALESCE(NULLIF(?, ''), surname),
                given_name = COALESCE(NULLIF(?, ''), given_name),
                courtesy_name = COALESCE(NULLIF(?, ''), courtesy_name),
                confidence = CASE WHEN ? > confidence THEN ? ELSE confidence END,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (
            person_data.get("surname", ""),
            person_data.get("given_name", ""),
            person_data.get("courtesy_name", ""),
            person_data.get("confidence", 0),
            person_data.get("confidence", 0),
            person_id
        ))
    
    def get_statistics(self) -> Dict[str, Any]:
        """获取数据库统计信息"""
        with sqlite3.connect(self.db_path) as conn:
            stats = {}
            
            # 人物统计
            cursor = conn.execute("SELECT COUNT(*) FROM persons")
            stats["persons"] = cursor.fetchone()[0]
            
            # 关系统计
            cursor = conn.execute("SELECT COUNT(*) FROM relationships")
            stats["relationships"] = cursor.fetchone()[0]
            
            # 世代统计
            cursor = conn.execute("SELECT COUNT(*) FROM generations")
            stats["generations"] = cursor.fetchone()[0]
            
            # 处理文件统计
            cursor = conn.execute("SELECT COUNT(*) FROM processing_records")
            stats["processed_files"] = cursor.fetchone()[0]
            
            # 世代分布
            cursor = conn.execute("""
                SELECT generation_number, COUNT(*) 
                FROM generations 
                GROUP BY generation_number 
                ORDER BY generation_number
            """)
            stats["generation_distribution"] = dict(cursor.fetchall())
            
            # 关系类型分布
            cursor = conn.execute("""
                SELECT relation_type, COUNT(*) 
                FROM relationships 
                GROUP BY relation_type 
                ORDER BY COUNT(*) DESC
            """)
            stats["relationship_types"] = dict(cursor.fetchall())
            
            # 平均置信度
            cursor = conn.execute("SELECT AVG(confidence) FROM persons WHERE confidence > 0")
            avg_person_confidence = cursor.fetchone()[0]
            stats["avg_person_confidence"] = round(avg_person_confidence, 3) if avg_person_confidence else 0
            
            cursor = conn.execute("SELECT AVG(confidence) FROM relationships WHERE confidence > 0")
            avg_rel_confidence = cursor.fetchone()[0]
            stats["avg_relationship_confidence"] = round(avg_rel_confidence, 3) if avg_rel_confidence else 0
            
        return stats
    
    def query_persons(self, **kwargs) -> List[Dict[str, Any]]:
        """查询人物信息"""
        conditions = []
        params = []
        
        if kwargs.get("name"):
            conditions.append("name LIKE ?")
            params.append(f"%{kwargs['name']}%")
        
        if kwargs.get("surname"):
            conditions.append("surname = ?")
            params.append(kwargs["surname"])
        
        if kwargs.get("generation"):
            conditions.append("id IN (SELECT DISTINCT person1_id FROM relationships r JOIN generations g ON g.generation_number = ?)")
            params.append(kwargs["generation"])
        
        where_clause = " WHERE " + " AND ".join(conditions) if conditions else ""
        
        query = f"""
            SELECT id, name, surname, given_name, courtesy_name, confidence, 
                   source_file, created_at
            FROM persons
            {where_clause}
            ORDER BY name
        """
        
        with sqlite3.connect(self.db_path) as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.execute(query, params)
            return [dict(row) for row in cursor.fetchall()]
    
    def query_relationships(self, person_name: str = None) -> List[Dict[str, Any]]:
        """查询关系信息"""
        if person_name:
            query = """
                SELECT person1_name, person2_name, relation_type, confidence, source_file
                FROM relationships 
                WHERE person1_name = ? OR person2_name = ?
                ORDER BY confidence DESC
            """
            params = (person_name, person_name)
        else:
            query = """
                SELECT person1_name, person2_name, relation_type, confidence, source_file
                FROM relationships 
                ORDER BY person1_name, person2_name
            """
            params = ()
        
        with sqlite3.connect(self.db_path) as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.execute(query, params)
            return [dict(row) for row in cursor.fetchall()]