"""Tests for the new Food Choice redesign - meal_type/meal_option/sub_choices API."""

import pytest
from datetime import date, datetime
from zoneinfo import ZoneInfo
from unittest.mock import patch

PACIFIC = ZoneInfo("America/Los_Angeles")
AUTH = {"Authorization": "Bearer test-token-for-testing"}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _get_or_create_today_plan(client):
    """Return today's plan, auto-generating if needed."""
    resp = await client.get("/api/runsheet/today", headers=AUTH)
    assert resp.status_code == 200
    return resp.json()


async def _get_any_meal_item(client):
    """Return the first meal-category plan item from today's plan."""
    data = await _get_or_create_today_plan(client)
    meal = next((i for i in data["items"] if i["category"] == "meal"), data["items"][0])
    return meal


# ---------------------------------------------------------------------------
# TC-01  POST /food-choice - breakfast/hot_oatmeal
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_breakfast_hot_oatmeal(client):
    """POST /food-choice with meal_type=breakfast, meal_option=hot_oatmeal returns 201."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "breakfast",
        "meal_option": "hot_oatmeal",
        "sub_choices": {"fruit": "blueberries"},
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert data["meal_type"] == "breakfast"
    assert data["meal_option"] == "hot_oatmeal"
    assert data["sub_choices"] == {"fruit": "blueberries"}


# ---------------------------------------------------------------------------
# TC-02  POST /food-choice - lunch/veggie_bowl
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_lunch_veggie_bowl(client):
    """POST /food-choice with meal_type=lunch, meal_option=veggie_bowl returns 201."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "lunch",
        "meal_option": "veggie_bowl",
        "sub_choices": {
            "protein": "fish",
            "beans": "black",
            "grain": "five_grain",
            "vegetables": ["spinach", "kale"],
        },
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert data["meal_type"] == "lunch"
    assert data["meal_option"] == "veggie_bowl"
    assert data["sub_choices"]["protein"] == "fish"
    assert data["sub_choices"]["beans"] == "black"


# ---------------------------------------------------------------------------
# TC-03  POST /food-choice - dinner/veggie_bowl
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_dinner_veggie_bowl(client):
    """POST /food-choice with meal_type=dinner, meal_option=veggie_bowl returns 201."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "dinner",
        "meal_option": "veggie_bowl",
        "sub_choices": {
            "protein": "fish",
            "beans": "black",
            "grain": "five_grain",
            "vegetables": ["spinach", "kale"],
        },
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert data["meal_type"] == "dinner"
    assert data["meal_option"] == "veggie_bowl"


# ---------------------------------------------------------------------------
# TC-04  POST /food-choice - snack with multi-select sub_choices
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_snack_multi_select(client):
    """POST /food-choice with meal_type=snack, no meal_option, multi-select sub_choices."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "snack",
        "meal_option": None,
        "sub_choices": {"items": ["popcorn", "yogurt"], "vegetables": ["carrots"]},
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert data["meal_type"] == "snack"
    assert data["sub_choices"]["items"] == ["popcorn", "yogurt"]


# ---------------------------------------------------------------------------
# TC-05  POST /food-choice - meal_type=other requires custom_label + calories
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_other_meal_type_missing_fields(client):
    """meal_type=other without custom_label and calories returns 422."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "other",
    }, headers=AUTH)
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# TC-06  POST /food-choice - meal_type=other with custom_label + calories
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_other_meal_type_with_fields(client):
    """meal_type=other with custom_label and calories returns 201."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "other",
        "custom_label": "Ice cream",
        "calories": 500,
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert data["meal_type"] == "other"
    assert data["custom_label"] == "Ice cream"
    assert data["calories"] == 500


# ---------------------------------------------------------------------------
# TC-07  POST /food-choice - meal_option=other requires custom_label + calories
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_other_meal_option_missing_fields(client):
    """meal_option=other without custom_label and calories returns 422."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "breakfast",
        "meal_option": "other",
    }, headers=AUTH)
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# TC-08  POST /food-choice - meal_option=other with custom_label + calories
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_other_meal_option_with_fields(client):
    """meal_option=other with custom_label and calories returns 201."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "breakfast",
        "meal_option": "other",
        "custom_label": "Custom meal",
        "calories": 350,
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert data["meal_option"] == "other"
    assert data["custom_label"] == "Custom meal"
    assert data["calories"] == 350


# ---------------------------------------------------------------------------
# TC-09  POST /food-choice updates existing if already exists
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_updates_existing(client):
    """Second POST for same plan_item_id updates the existing record (no duplicate)."""
    meal_item = await _get_any_meal_item(client)

    await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "breakfast",
        "meal_option": "hot_oatmeal",
        "sub_choices": {"fruit": "blueberries"},
    }, headers=AUTH)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "breakfast",
        "meal_option": "cold_oatmeal",
        "sub_choices": {"fruit": "strawberries"},
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert data["meal_option"] == "cold_oatmeal"
    assert data["sub_choices"]["fruit"] == "strawberries"


# ---------------------------------------------------------------------------
# TC-10  GET /food-options - returns 200 with bearer token
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_returns_200(client):
    """GET /food-options returns 200 with valid bearer token."""
    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    assert resp.status_code == 200


# ---------------------------------------------------------------------------
# TC-11  GET /food-options - 401 without bearer token
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_requires_auth(client):
    """GET /food-options returns 401 without auth token."""
    resp = await client.get("/api/runsheet/food-options")
    assert resp.status_code == 401


# ---------------------------------------------------------------------------
# TC-12  GET /food-options - breakfast key with hot_oatmeal, cold_oatmeal options
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_breakfast_options(client):
    """GET /food-options returns breakfast key with hot_oatmeal and cold_oatmeal."""
    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    data = resp.json()
    assert "breakfast" in data
    assert "hot_oatmeal" in data["breakfast"]["options"]
    assert "cold_oatmeal" in data["breakfast"]["options"]


# ---------------------------------------------------------------------------
# TC-13  GET /food-options - lunch/dinner has veggie_bowl with sub_choices
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_lunch_dinner_veggie_bowl(client):
    """GET /food-options returns lunch and dinner with veggie_bowl option."""
    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    data = resp.json()
    assert "lunch" in data
    assert "dinner" in data
    assert "veggie_bowl" in data["lunch"]["options"]
    assert "veggie_bowl" in data["dinner"]["options"]
    assert "veggie_bowl" in data["lunch"]["sub_choices"]
    assert "veggie_bowl" in data["dinner"]["sub_choices"]


# ---------------------------------------------------------------------------
# TC-14  GET /food-options - veggie_bowl sub_choices has required keys
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_veggie_bowl_sub_choices_keys(client):
    """veggie_bowl sub_choices has protein, beans, grain, vegetables keys."""
    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    data = resp.json()
    vb = data["lunch"]["sub_choices"]["veggie_bowl"]
    assert "protein" in vb
    assert "beans" in vb
    assert "grain" in vb
    assert "vegetables" in vb


# ---------------------------------------------------------------------------
# TC-15  GET /food-options - vegetables in veggie_bowl from stocked pantry
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_veggie_bowl_uses_stocked_pantry(client):
    """Vegetables in veggie_bowl sub_choices come from pantry WHERE currently_stocked=True."""
    await client.post("/api/pantry/seed", headers=AUTH)
    await client.put("/api/pantry", json={
        "items": [
            {"name": "Spinach", "category": "vegetable", "currently_stocked": True},
            {"name": "Kale", "category": "vegetable", "currently_stocked": True},
        ]
    }, headers=AUTH)

    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    data = resp.json()
    vegs = data["lunch"]["sub_choices"]["veggie_bowl"]["vegetables"]
    assert "Spinach" in vegs
    assert "Kale" in vegs


# ---------------------------------------------------------------------------
# TC-16  GET /food-options - fruits in breakfast from stocked pantry
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_breakfast_uses_stocked_pantry(client):
    """Fruits in breakfast sub_choices come from pantry WHERE currently_stocked=True."""
    await client.post("/api/pantry/seed", headers=AUTH)
    await client.put("/api/pantry", json={
        "items": [
            {"name": "Blueberries", "category": "fruit", "currently_stocked": True},
            {"name": "Strawberries", "category": "fruit", "currently_stocked": True},
        ]
    }, headers=AUTH)

    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    data = resp.json()
    hot_oatmeal_fruits = data["breakfast"]["sub_choices"]["hot_oatmeal"]["fruit"]
    assert "Blueberries" in hot_oatmeal_fruits
    assert "Strawberries" in hot_oatmeal_fruits


# ---------------------------------------------------------------------------
# TC-17  GET /food-options - snack has multi_select: true
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_snack_multi_select(client):
    """GET /food-options snack section has multi_select: true."""
    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    data = resp.json()
    assert "snack" in data
    assert data["snack"]["multi_select"] is True


# ---------------------------------------------------------------------------
# TC-18  GET /food-options - snack options include expected items
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_food_options_snack_options(client):
    """GET /food-options snack options include popcorn, yogurt, vegetables, fruit, other."""
    resp = await client.get("/api/runsheet/food-options", headers=AUTH)
    data = resp.json()
    snack_opts = data["snack"]["options"]
    for expected in ["popcorn", "yogurt", "vegetables", "fruit", "other"]:
        assert expected in snack_opts, f"Expected '{expected}' in snack options"


# ---------------------------------------------------------------------------
# TC-19  auto_generate creates FoodChoice with meal_type=breakfast
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_auto_generate_creates_breakfast_food_choice(client):
    """auto_generate_plan creates FoodChoice with meal_type=breakfast for breakfast items."""
    # Wednesday 2026-04-22 has 'Breakfast - Oatmeal' with meal_slot=breakfast
    target_date = date(2026, 4, 22)  # Wednesday
    with patch("app.routers.runsheet.datetime") as mock_dt:
        mock_dt.now.return_value.date.return_value = target_date
        resp = await client.get("/api/runsheet/today", headers=AUTH)

    assert resp.status_code == 200
    data = resp.json()
    food_choice_items = [i for i in data["items"] if i.get("food_choice") is not None]
    meal_types = [i["food_choice"]["meal_type"] for i in food_choice_items]
    assert "breakfast" in meal_types


# ---------------------------------------------------------------------------
# TC-20  auto_generate creates FoodChoice with meal_type=dinner
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_auto_generate_creates_dinner_food_choice(client):
    """auto_generate_plan creates FoodChoice with meal_type=dinner for dinner items."""
    target_date = date(2026, 4, 22)  # Wednesday - has Dinner with meal_slot=dinner
    with patch("app.routers.runsheet.datetime") as mock_dt:
        mock_dt.now.return_value.date.return_value = target_date
        resp = await client.get("/api/runsheet/today", headers=AUTH)

    assert resp.status_code == 200
    data = resp.json()
    food_choice_items = [i for i in data["items"] if i.get("food_choice") is not None]
    meal_types = [i["food_choice"]["meal_type"] for i in food_choice_items]
    assert "dinner" in meal_types


# ---------------------------------------------------------------------------
# TC-21  auto_generate creates FoodChoice with meal_type=snack
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_auto_generate_creates_snack_food_choice(client):
    """auto_generate_plan creates FoodChoice with meal_type=snack for snack items."""
    target_date = date(2026, 4, 22)  # Wednesday - has Snacks with meal_slot=snack
    with patch("app.routers.runsheet.datetime") as mock_dt:
        mock_dt.now.return_value.date.return_value = target_date
        resp = await client.get("/api/runsheet/today", headers=AUTH)

    assert resp.status_code == 200
    data = resp.json()
    food_choice_items = [i for i in data["items"] if i.get("food_choice") is not None]
    meal_types = [i["food_choice"]["meal_type"] for i in food_choice_items]
    assert "snack" in meal_types


# ---------------------------------------------------------------------------
# TC-22  auto_generate on Saturday creates midday Lunch item
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_auto_generate_saturday_has_midday_lunch(client):
    """auto_generate_plan on Saturday creates a 'Lunch (Midday)' item with meal_type=lunch."""
    target_date = date(2026, 4, 25)  # Saturday
    with patch("app.routers.runsheet.datetime") as mock_dt:
        mock_dt.now.return_value.date.return_value = target_date
        resp = await client.get("/api/runsheet/today", headers=AUTH)

    assert resp.status_code == 200
    data = resp.json()
    lunch_items = [
        i for i in data["items"]
        if i.get("food_choice") is not None
        and i["food_choice"]["meal_type"] == "lunch"
        and "Midday" in i["label"]
    ]
    assert len(lunch_items) >= 1, "Saturday should have a midday Lunch item"


# ---------------------------------------------------------------------------
# TC-23  auto_generate on Sunday creates midday Lunch item
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_auto_generate_sunday_has_midday_lunch(client):
    """auto_generate_plan on Sunday creates a 'Lunch (Midday)' item with meal_type=lunch."""
    target_date = date(2026, 4, 26)  # Sunday
    with patch("app.routers.runsheet.datetime") as mock_dt:
        mock_dt.now.return_value.date.return_value = target_date
        resp = await client.get("/api/runsheet/today", headers=AUTH)

    assert resp.status_code == 200
    data = resp.json()
    lunch_items = [
        i for i in data["items"]
        if i.get("food_choice") is not None
        and i["food_choice"]["meal_type"] == "lunch"
        and "Midday" in i["label"]
    ]
    assert len(lunch_items) >= 1, "Sunday should have a midday Lunch item"


# ---------------------------------------------------------------------------
# TC-24  auto_generate on Monday does NOT create midday Lunch item
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_auto_generate_monday_no_midday_lunch(client):
    """auto_generate_plan on Monday (weekday) does NOT create a midday Lunch item."""
    target_date = date(2026, 4, 27)  # Monday
    with patch("app.routers.runsheet.datetime") as mock_dt:
        mock_dt.now.return_value.date.return_value = target_date
        resp = await client.get("/api/runsheet/today", headers=AUTH)

    assert resp.status_code == 200
    data = resp.json()
    midday_items = [
        i for i in data["items"]
        if "Midday" in i.get("label", "")
        and i.get("food_choice") is not None
        and i["food_choice"]["meal_type"] == "lunch"
    ]
    assert len(midday_items) == 0, "Monday should NOT have a midday Lunch item"


# ---------------------------------------------------------------------------
# TC-25  FoodChoice row has logged_at set on creation
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_food_choice_has_logged_at(client):
    """FoodChoice row has logged_at set on creation."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "breakfast",
        "meal_option": "hot_oatmeal",
        "sub_choices": {"fruit": "blueberries"},
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert "logged_at" in data
    assert data["logged_at"] is not None


# ---------------------------------------------------------------------------
# TC-26  POST /food-choice returns all expected fields in response
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_response_fields(client):
    """POST /food-choice returns meal_type, meal_option, sub_choices, logged_at."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "lunch",
        "meal_option": "veggie_bowl",
        "sub_choices": {"protein": "fish", "vegetables": ["kale"]},
    }, headers=AUTH)
    assert resp.status_code == 201
    data = resp.json()
    assert "meal_type" in data
    assert "meal_option" in data
    assert "sub_choices" in data
    assert "logged_at" in data
    assert "id" in data
    assert "plan_item_id" in data


# ---------------------------------------------------------------------------
# TC-27  GET /today returns food_choice with meal_type set
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_today_food_choice_has_meal_type(client):
    """After recording a food choice, GET /today shows food_choice with meal_type."""
    resp = await client.get("/api/runsheet/today", headers=AUTH)
    meal_item = next(
        (i for i in resp.json()["items"] if i["category"] == "meal"),
        resp.json()["items"][0],
    )

    await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "snack",
        "meal_option": None,
        "sub_choices": {"items": ["popcorn"]},
    }, headers=AUTH)

    resp = await client.get("/api/runsheet/today", headers=AUTH)
    items_by_id = {i["id"]: i for i in resp.json()["items"]}
    fc = items_by_id[meal_item["id"]]["food_choice"]
    assert fc is not None
    assert fc["meal_type"] == "snack"


# ---------------------------------------------------------------------------
# TC-28  POST /food-choice - invalid meal_type returns 422
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_invalid_meal_type(client):
    """POST /food-choice with invalid meal_type returns 422."""
    meal_item = await _get_any_meal_item(client)

    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": meal_item["id"],
        "meal_type": "invalid_meal_type",
        "meal_option": "hot_oatmeal",
    }, headers=AUTH)
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# TC-29  POST /food-choice - nonexistent plan_item_id returns 404
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_nonexistent_plan_item(client):
    """POST /food-choice for nonexistent plan_item_id returns 404."""
    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": 99999,
        "meal_type": "breakfast",
        "meal_option": "hot_oatmeal",
    }, headers=AUTH)
    assert resp.status_code == 404


# ---------------------------------------------------------------------------
# TC-30  POST /food-choice - 401 without auth token
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_post_food_choice_requires_auth(client):
    """POST /food-choice returns 401 without auth token."""
    resp = await client.post("/api/runsheet/food-choice", json={
        "plan_item_id": 1,
        "meal_type": "breakfast",
        "meal_option": "hot_oatmeal",
    })
    assert resp.status_code == 401
