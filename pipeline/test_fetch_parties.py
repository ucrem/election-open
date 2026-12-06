from datetime import date

import pytest

from pipeline.fetch_parties import read_register


def row(key, number, name, notes="", path="/statute.pdf"):
    return f"""
        <tr id="{key}">
          <td class="delibera_linkata_kb">Deliberazione n. {number}/IR</td>
          <td class="partito_statuto_gazzetta">
            <span class="partito">{name}</span><a href="{path}">(statuto)</a>
            <p>{notes}</p>
          </td>
        </tr>
    """


def register(*rows):
    return f"""
        <div id="delibere_iscrizioni">
          <table class="lista_delibere_partiti_table">{''.join(rows)}</table>
        </div>
    """.encode()


def test_excludes_registry_removals_and_keeps_annual_benefit_exclusions():
    data = read_register(register(
        row("a", "1", "Partito Ésempio", "Cancellazione per l'esercizio 2024"),
        row("b", "2", "Partito cancellato", "Cancellazione dal registro dei partiti politici"),
        row("c", "74", "Partito Liberaldemocratico"),
        row("lista_delibere_partiti_li_1357", "74", ""),
        row("d", "76", "", path="/statutos/000/001/363/statute.pdf"),
    ), date(2026, 12, 6))
    assert data["source"]["excludedRemovals"] == 1
    assert [party["id"] for party in data["parties"]] == ["it-ir-01", "it-ir-74", "it-ir-76"]
    assert data["parties"][0]["name"] == "Partito Ésempio"
    assert data["parties"][-1]["nameSourceUrl"].startswith("https://www.gazzettaufficiale.it/")


def test_rejects_an_unrecognized_nameless_registration():
    content = register(row("a", "1", "Partito Esempio"), row("blank", "79", ""))
    with pytest.raises(ValueError, match="Unnamed registration"):
        read_register(content, date(2026, 12, 6))
