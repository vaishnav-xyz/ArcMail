import os
import unittest
from unittest.mock import patch

from backend.storage import MailboxStore


class ProductionStorageTest(unittest.TestCase):
    @patch.dict(os.environ, VERCEL="1", DATABASE_URL="postgres://example.invalid/test")
    def test_unavailable_postgres_does_not_redirect_delivery_to_sqlite(self):
        with patch.object(MailboxStore, "_connect_postgres", side_effect=ConnectionError), \
                patch("backend.storage.sqlite3.connect") as sqlite:
            with self.assertRaises(ConnectionError):
                MailboxStore()
            sqlite.assert_not_called()

    @patch.dict(os.environ, VERCEL="1", DATABASE_URL="invalid")
    def test_invalid_database_url_is_rejected(self):
        with self.assertRaises(ValueError):
            MailboxStore()
