use anyhow::Result;
use clap::Parser;
use console::{style, Term};
use tracing_subscriber;

mod commands;
mod config;
mod interactive;
mod utils;

use interactive::InteractiveSession;

#[derive(Parser)]
#[command(name = "genealogy")]
#[command(about = "族谱数据处理和管理工具 - 交互式界面")]
#[command(version = "0.1.0")]
struct Cli {
    /// 启用详细日志输出
    #[arg(short, long)]
    verbose: bool,

    /// 工作目录路径
    #[arg(short, long, default_value = ".")]
    workspace: String,

    /// 非交互模式（直接执行命令）
    #[arg(long)]
    non_interactive: bool,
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
    show_welcome();

    // 启动交互式会话
    let mut session = InteractiveSession::new(&cli.workspace);
    session.run().await?;

    Ok(())
}

fn show_welcome() {
    let term = Term::stdout();
    let _ = term.clear_screen();

    println!("{}", style("🏛️  族谱数据处理工具").bold().cyan());
    println!();
    println!("欢迎使用族谱数据处理和管理工具！");
    println!("本工具将帮助您：");
    println!("  📁 管理族谱项目");
    println!("  🗄️  处理SQL数据文件");
    println!("  📄 转换为YAML配置");
    println!("  ✅ 验证数据完整性");
    println!("  📊 导出各种格式");
    println!();
    println!("{}", style("按 Ctrl+C 随时退出").dim());
    println!();
}
