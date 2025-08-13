use anyhow::Result;
use clap::{Parser, Subcommand};
use console::style;
use std::path::PathBuf;
use tracing_subscriber;

mod commands;

#[derive(Parser)]
#[command(name = "genealogy")]
#[command(about = "族谱数据处理和管理工具")]
#[command(version = "0.1.0")]
struct Cli {
    /// 启用详细日志输出
    #[arg(short, long)]
    verbose: bool,

    /// 工作目录路径
    #[arg(short, long, default_value = "workspace")]
    workspace: PathBuf,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// 初始化族谱数据库
    Init,
    /// 导入 SQL 数据文件
    Import {
        /// SQL文件模式匹配（可选）
        #[arg(short, long)]
        pattern: Option<String>,
    },
    /// 验证数据完整性
    Validate {
        /// 验证范围 (all, relationships, generations, names, import)
        #[arg(short, long, default_value = "all")]
        scope: String,
        /// SQL文件目录（仅用于import验证）
        #[arg(long)]
        sql_dir: Option<PathBuf>,
        /// 只验证不导入（仅用于import验证）
        #[arg(long)]
        dry_run: bool,
    },
    /// 导出数据
    Export {
        /// 输出格式 (yaml, json, sql)
        #[arg(short, long, default_value = "yaml")]
        format: String,
        /// 输出文件路径
        #[arg(short, long)]
        output: Option<PathBuf>,
    },
    /// 显示统计信息
    Stats,
    /// 列出文件
    List {
        /// 目录名称（可选）
        directory: Option<String>,
    },
}


#[tokio::main]
async fn main() -> Result<()> {
    let cli = Cli::parse();

    // 设置日志级别
    let log_level = if cli.verbose { "debug" } else { "info" };
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::new(log_level))
        .init();

    // 显示欢迎信息
    show_banner();

    // 执行命令
    match cli.command {
        Commands::Init => commands::handle_init(&cli.workspace).await,
        Commands::Import { pattern } => commands::handle_import(&cli.workspace, pattern).await,
        Commands::Validate { scope, sql_dir, dry_run } => {
            if scope == "import" {
                let options = commands::validate::ImportValidationOptions {
                    sql_dir: sql_dir.unwrap_or_else(|| cli.workspace.join("workspace/structured-sql")),
                    dry_run,
                    verbose: cli.verbose,
                };
                commands::validate::handle_validate_import(&cli.workspace, options).await
            } else {
                commands::handle_validate(&cli.workspace, &scope).await
            }
        },
        Commands::Export { format, output } => commands::handle_export(&cli.workspace, &format, output).await,
        Commands::Stats => commands::handle_stats(&cli.workspace).await,
        Commands::List { directory } => commands::handle_list(&cli.workspace, directory).await,
    }
}

fn show_banner() {
    println!("{}", style("🏛️  族谱数据处理工具 v0.1.0").bold().cyan());
    println!("{}", style("处理和管理族谱数据的命令行工具").dim());
    println!();
}