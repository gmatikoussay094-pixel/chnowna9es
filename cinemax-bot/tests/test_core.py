import pytest
from cinemax.db import Database
from cinemax.i18n import t

def test_database_users_languages_and_library(tmp_path):
    db=Database(str(tmp_path/'test.db'))
    db.touch_user(42,'tester')
    assert db.language(42)=='fr'
    db.set_language(42,'ar')
    assert db.language(42)=='ar'
    db.add_library('Example','Description','file-123','video',42)
    assert len(db.library('Exam'))==1
    assert db.stats()=={'users':1,'library':1}
    assert db.remove_library(1) is True
    assert db.stats()['library']==0

def test_translation_fallback():
    assert 'Bienvenue' in t('fr','welcome')
    assert 'أهلاً' in t('ar','welcome')
    assert t('fr','missing_key')=='missing_key'
