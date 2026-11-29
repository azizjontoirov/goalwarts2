def test_auto_substitute_after_five_starters(client, auth_headers):
    org_headers = auth_headers("squad_org", "organizer")
    team_id = client.post(
        "/api/v1/teams/",
        json={"name": "Samarqand United", "city": "Samarqand"},
        headers=org_headers,
    ).json()["id"]

    starters = [
        (1, "Alisson Becker", "Darvozabon"),
        (4, "Virgil van Dijk", "Himoyachi"),
        (17, "Kevin De Bruyne", "Yarim himoyachi"),
        (5, "Jude Bellingham", "Yarim himoyachi"),
        (7, "Cristiano Ronaldo", "Hujumchi"),
    ]
    for num, name, pos in starters:
        res = client.post(
            "/api/v1/players/",
            json={"full_name": name, "team_id": team_id, "jersey_number": num, "position": pos},
            headers=org_headers,
        )
        assert res.status_code == 201
        assert res.json()["is_starter"] is True

    # 6-o'yinchida is_starter berilmasa -> avtomatik False (Zaxira) bo'ladi
    sub_res = client.post(
        "/api/v1/players/",
        json={
            "full_name": "Boburbek Abdixoliqov",
            "team_id": team_id,
            "jersey_number": 10,
            "position": "Hujumchi",
        },
        headers=org_headers,
    )
    assert sub_res.status_code == 201
    assert sub_res.json()["is_starter"] is False


def test_swap_patch_and_delete_players(client, auth_headers):
    org_headers = auth_headers("swap_org", "organizer")
    viewer_headers = auth_headers("swap_viewer", "viewer")

    team_id = client.post(
        "/api/v1/teams/",
        json={"name": "Registon FC", "city": "Samarqand"},
        headers=org_headers,
    ).json()["id"]

    starter = client.post(
        "/api/v1/players/",
        json={
            "full_name": "Sardorbek Rahimov",
            "team_id": team_id,
            "jersey_number": 7,
            "position": "Hujumchi",
            "is_starter": True,
        },
        headers=org_headers,
    ).json()

    sub = client.post(
        "/api/v1/players/",
        json={
            "full_name": "Azizbek Amonov",
            "team_id": team_id,
            "jersey_number": 11,
            "position": "Yarim himoyachi",
            "is_starter": False,
        },
        headers=org_headers,
    ).json()

    # Viewer almashtira olmaydi va o'chira olmaydi
    assert (
        client.post(
            f"/api/v1/teams/{team_id}/players/swap",
            json={"starter_id": starter["id"], "sub_id": sub["id"]},
            headers=viewer_headers,
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/players/{sub['id']}", headers=viewer_headers).status_code == 403

    # Jonli almashtirish (swap + pozitsiya almashinuvi)
    swap_res = client.post(
        f"/api/v1/teams/{team_id}/players/swap",
        json={"starter_id": starter["id"], "sub_id": sub["id"], "swap_positions": True},
        headers=org_headers,
    )
    assert swap_res.status_code == 200
    body = swap_res.json()
    assert body["swapped_in"]["id"] == sub["id"]
    assert body["swapped_in"]["is_starter"] is True
    assert body["swapped_in"]["position"] == "Hujumchi"
    assert body["swapped_out"]["id"] == starter["id"]
    assert body["swapped_out"]["is_starter"] is False

    # PATCH orqali holatni qo'lda o'zgartirish
    patch_res = client.patch(
        f"/api/v1/players/{starter['id']}",
        json={"is_starter": True},
        headers=org_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["is_starter"] is True

    # DELETE orqali o'yinchini o'chirish
    del_res = client.delete(f"/api/v1/players/{sub['id']}", headers=org_headers)
    assert del_res.status_code == 204

    remaining = client.get(f"/api/v1/teams/{team_id}/players").json()
    assert len(remaining) == 1
    assert remaining[0]["id"] == starter["id"]
