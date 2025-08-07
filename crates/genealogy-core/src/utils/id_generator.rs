use crate::errors::Result;
use sea_orm::ConnectionTrait;
use sea_orm::{DatabaseConnection, FromQueryResult, Statement, Value};
use uuid::Uuid;
/// 人物ID生成器
///
/// 实现 "generation-代数-编号" 格式的ID生成规则
/// 例如: generation-01-001, generation-02-005
pub struct PersonIdGenerator;

#[derive(Debug, FromQueryResult)]
struct GenerationCount {
    max_number: Option<i32>,
}

impl PersonIdGenerator {
    /// 为指定代数生成下一个人物ID
    ///
    /// # 参数
    /// - `db`: 数据库连接
    /// - `genealogy_id`: 族谱ID
    /// - `generation`: 世代数（1=始祖，2=二世，等等）
    ///
    /// # 返回
    /// 格式为 "generation-{代数:02d}-{编号:03d}" 的ID字符串
    ///
    /// # 示例
    /// ```rust
    /// let id = PersonIdGenerator::generate_next_id(&db, genealogy_id, 3).await?;
    /// // 可能返回: "generation-03-001" 或 "generation-03-015"
    /// ```
    pub async fn generate_next_id(
        db: &DatabaseConnection,
        genealogy_id: Uuid,
        generation: i32,
    ) -> Result<String> {
        // 查询当前代数的最大编号
        let query = Statement::from_sql_and_values(
            db.get_database_backend(),
            r#"
            SELECT MAX(CAST(SUBSTR(id, -3) AS INTEGER)) as max_number 
            FROM persons 
            WHERE genealogy_id = ? 
            AND generation = ?
            AND id LIKE 'generation-__-___'
            "#,
            vec![
                Value::from(genealogy_id.to_string()),
                Value::from(generation),
            ],
        );

        let result = GenerationCount::find_by_statement(query).one(db).await?;

        // 计算下一个编号
        let next_number = match result {
            Some(count) => count.max_number.unwrap_or(0) + 1,
            None => 1,
        };

        // 生成ID
        let id = format!("generation-{:02}-{:03}", generation, next_number);
        Ok(id)
    }

    /// 验证ID格式是否符合规范
    ///
    /// # 参数
    /// - `id`: 要验证的ID字符串
    ///
    /// # 返回
    /// 如果格式正确返回 Some((generation, number))，否则返回 None
    pub fn validate_id_format(id: &str) -> Option<(i32, i32)> {
        let parts: Vec<&str> = id.split('-').collect();
        if parts.len() != 3 || parts[0] != "generation" {
            return None;
        }

        let generation = parts[1].parse::<i32>().ok()?;
        let number = parts[2].parse::<i32>().ok()?;

        // 验证格式：代数应该是01-99，编号应该是001-999
        if generation < 1 || generation > 99 || number < 1 || number > 999 {
            return None;
        }

        // 验证零填充格式
        if parts[1].len() != 2 || parts[2].len() != 3 {
            return None;
        }

        Some((generation, number))
    }

    /// 从ID中提取代数
    pub fn extract_generation(id: &str) -> Option<i32> {
        Self::validate_id_format(id).map(|(generation, _)| generation)
    }

    /// 从ID中提取编号
    pub fn extract_number(id: &str) -> Option<i32> {
        Self::validate_id_format(id).map(|(_, number)| number)
    }

    /// 批量生成指定代数的多个ID
    ///
    /// # 参数
    /// - `db`: 数据库连接
    /// - `genealogy_id`: 族谱ID
    /// - `generation`: 世代数
    /// - `count`: 需要生成的ID数量
    ///
    /// # 返回
    /// ID字符串向量
    pub async fn generate_batch_ids(
        db: &DatabaseConnection,
        genealogy_id: Uuid,
        generation: i32,
        count: usize,
    ) -> Result<Vec<String>> {
        // 获取当前最大编号
        let query = Statement::from_sql_and_values(
            db.get_database_backend(),
            r#"
            SELECT MAX(CAST(SUBSTR(id, -3) AS INTEGER)) as max_number 
            FROM persons 
            WHERE genealogy_id = ? 
            AND generation = ?
            AND id LIKE 'generation-__-___'
            "#,
            vec![
                Value::from(genealogy_id.to_string()),
                Value::from(generation),
            ],
        );

        let result = GenerationCount::find_by_statement(query).one(db).await?;

        let start_number = match result {
            Some(count) => count.max_number.unwrap_or(0) + 1,
            None => 1,
        };

        // 生成批量ID
        let mut ids = Vec::with_capacity(count);
        for i in 0..count {
            let number = start_number + i as i32;
            if number > 999 {
                return Err(crate::errors::GenealogyError::InvalidOperation(format!(
                    "Generation {} exceeds maximum capacity (999 persons)",
                    generation
                )));
            }
            ids.push(format!("generation-{:02}-{:03}", generation, number));
        }

        Ok(ids)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_id_format() {
        // 有效格式
        assert_eq!(
            PersonIdGenerator::validate_id_format("generation-01-001"),
            Some((1, 1))
        );
        assert_eq!(
            PersonIdGenerator::validate_id_format("generation-15-234"),
            Some((15, 234))
        );

        // 无效格式
        assert_eq!(
            PersonIdGenerator::validate_id_format("generation-1-001"),
            None
        ); // 代数格式错误
        assert_eq!(
            PersonIdGenerator::validate_id_format("generation-01-1"),
            None
        ); // 编号格式错误
        assert_eq!(PersonIdGenerator::validate_id_format("person-01-001"), None); // 前缀错误
        assert_eq!(
            PersonIdGenerator::validate_id_format("generation-00-001"),
            None
        ); // 代数为0
        assert_eq!(
            PersonIdGenerator::validate_id_format("generation-01-000"),
            None
        ); // 编号为0
    }

    #[test]
    fn test_extract_generation() {
        assert_eq!(
            PersonIdGenerator::extract_generation("generation-01-001"),
            Some(1)
        );
        assert_eq!(
            PersonIdGenerator::extract_generation("generation-15-234"),
            Some(15)
        );
        assert_eq!(
            PersonIdGenerator::extract_generation("invalid-format"),
            None
        );
    }

    #[test]
    fn test_extract_number() {
        assert_eq!(
            PersonIdGenerator::extract_number("generation-01-001"),
            Some(1)
        );
        assert_eq!(
            PersonIdGenerator::extract_number("generation-15-234"),
            Some(234)
        );
        assert_eq!(PersonIdGenerator::extract_number("invalid-format"), None);
    }
}
