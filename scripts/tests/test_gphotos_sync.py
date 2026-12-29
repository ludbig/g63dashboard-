import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import gphotos_sync as g


class TestReconcile(unittest.TestCase):
    def manifest(self, **items):
        return {"version": 1, "items": {k: {"file": v + ".jpg", "title": k, "sha256": "x", "synced_at": "2026-01-01T00:00:00Z"} for k, v in items.items()}}

    def test_alta_cambio_baja(self):
        remoto = {"a", "c"}                      # b ya no está, c nueva, a ya existía
        plan = g.reconcile(remoto, self.manifest(a="a", b="b"))
        self.assertEqual(plan["download"], ["c"])
        self.assertEqual(plan["delete"], ["b"])
        self.assertEqual(plan["keep"], ["a"])

    def test_fichero_perdido_se_redescarga(self):
        plan = g.reconcile({"a", "c"}, self.manifest(a="a", c="c"), existing_files={"c.jpg"})
        self.assertEqual(plan["download"], ["a"])   # a está en manifest pero no en disco
        self.assertEqual(plan["keep"], ["c"])
        self.assertEqual(plan["delete"], [])

    def test_inventario_vacio_es_error(self):
        with self.assertRaises(g.SyncError):
            g.reconcile(set(), self.manifest(a="a"))
        # y con allow_empty sí se vacía
        plan = g.reconcile(set(), self.manifest(a="a"), allow_empty=True)
        self.assertEqual(plan["delete"], ["a"])

    def test_id_deriva_del_token(self):
        self.assertEqual(g.item_id("AbC123-_token"), g.item_id("AbC123-_token"))
        self.assertRegex(g.item_id("x"), r"^[a-f0-9]{16}$")

    def test_ext_por_magia(self):
        self.assertEqual(g.ext_from_magic(b"\xff\xd8\xff\xe0..."), "jpg")
        self.assertEqual(g.ext_from_magic(b"\x89PNG\r\n\x1a\n"), "png")
        self.assertEqual(g.ext_from_magic(b"RIFF\x00\x00\x00\x00WEBPVP8 "), "webp")
        self.assertEqual(g.ext_from_magic(b"\x00\x00\x00\x18ftypheic"), "heic")
        self.assertIsNone(g.ext_from_magic(b"basura"))


if __name__ == "__main__":
    unittest.main()
