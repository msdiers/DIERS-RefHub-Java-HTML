"""Compatibility entry point; the v0.17.3.1 GUI regression supersedes this test."""
from pathlib import Path
import runpy
runpy.run_path(str(Path(__file__).with_name('gui_team_01731.py')),run_name='__main__')
